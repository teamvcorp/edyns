'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/dal'
import { getTenantById } from '@/lib/tenants'
import {
  PROGRAMS,
  programOf,
  carEligibleOn,
  carTrustComplete,
  CAR_TRUST_MONTHS,
  VALUATION_MAX_AGE_DAYS,
} from '@/lib/programs'
import { balancesFor } from '@/lib/program-ledger'
import { assignCar, getCarAssignment, returnCar } from '@/lib/car-assignments'
import { getCar, carTitle, markCarAssigned, markCarAvailable } from '@/lib/cars'
import { settleRequestOnAssign } from '@/lib/car-requests'
import { checkCarPlacement, isValuationFresh, verifiedIncomeCents } from '@/lib/tier-rules'
import { sendCarAssignedEmail } from '@/lib/email'
import { logError, logWarn } from '@/lib/log'

/**
 * Car program (lib/car-assignments.ts): admins provide an edynsgate-owned car
 * (insurance paid by edynsgate) after the trust period, and mark it returned
 * when the tenant stops paying or leaves. Admin-only; every rule is re-checked
 * here on the server.
 *
 * Tier rules at assignment (docs/plans/tiers.md, lib/tier-rules.ts):
 *   - catalog car only, with a third-party valuation ≤ VALUATION_MAX_AGE_DAYS old
 *     (re-checked atomically in markCarAssigned);
 *   - tenant needs VERIFIED income; car value ≤ 12× income (rule 1, no override);
 *   - car tier ≤ the "2 below" placement tier unless a family-size override reason
 *     is given (rule 5) — the reason is stored on the assignment and logged.
 * The tenant's 10% car payment never depends on the car's value.
 */

export type CarFormState = { error?: string; ok?: string } | undefined

const MAX_SHORT = 100
const MAX_TEXT = 500

const field = (fd: FormData, k: string, max: number) =>
  String(fd.get(k) ?? '')
    .trim()
    .slice(0, max)

function revalidateCar(tenantId: string) {
  revalidatePath(`/admin/tenants/${tenantId}`)
  revalidatePath('/tenants')
  revalidatePath('/cars')
  revalidatePath('/admin/cars')
}

export async function assignCarAction(_prev: CarFormState, fd: FormData): Promise<CarFormState> {
  const session = await requireRole('admin', '/admin/login')

  const tenantId = String(fd.get('tenantId') ?? '')
  const carId = field(fd, 'carId', 40) || undefined
  let vehicle = field(fd, 'vehicle', 200)
  let vin = field(fd, 'vin', MAX_SHORT)
  let plate = field(fd, 'plate', MAX_SHORT)
  const insurance = field(fd, 'insurance', 200)
  const notes = field(fd, 'notes', MAX_TEXT)
  const early = fd.get('early') === 'on'
  const overrideReason = field(fd, 'overrideReason', MAX_TEXT)

  // TIERS (docs/plans/tiers.md): every assignment needs a fleet car with a recent
  // third-party valuation, so off-catalog free-text cars can't be assigned any
  // more — add the car to the fleet (/admin/cars/new) and value it first.
  if (!carId) {
    return { error: 'Pick a car from the catalog. Add other cars to the fleet and record a valuation first.' }
  }
  const fleetCar = await getCar(carId)
  if (!fleetCar) return { error: 'That car is no longer in the catalog.' }
  if (fleetCar.status !== 'available') return { error: 'That car isn’t available — pick another or refresh.' }
  // The catalog record supplies the description / VIN / plate (typed values still win, e.g. a new plate).
  vehicle ||= [carTitle(fleetCar), fleetCar.color].filter(Boolean).join(', ')
  vin ||= fleetCar.vin ?? ''
  plate ||= fleetCar.plate ?? ''

  const tenant = await getTenantById(tenantId)
  if (!tenant) return { error: 'Tenant not found.' }
  if (PROGRAMS[programOf(tenant)].carRate === 0) return { error: 'This tenant isn’t in the car program.' }
  if (tenant.status !== 'approved') return { error: 'Approve the tenant first.' }

  // Rules 1 + 5 against VERIFIED income (blocked without it — owner decision 2026-12-16).
  const now = new Date()
  const placement = checkCarPlacement({
    carValueCents: fleetCar.programValueCents,
    incomeCents: verifiedIncomeCents(tenant.employment),
    overrideReason,
  })
  if (!placement.ok) return { error: placement.message }
  // Friendly pre-check; the binding check is inside markCarAssigned below.
  if (!isValuationFresh(fleetCar.lastValuedAt, now)) {
    return {
      error: `This car’s last valuation is older than ${VALUATION_MAX_AGE_DAYS} days (or missing). Record a new third-party valuation on the car’s page first.`,
    }
  }

  // Trust period: CAR_TRUST_MONTHS of payments, unless the admin explicitly goes early.
  const { firstCarPaymentAt } = await balancesFor(tenantId)
  const eligibleOn = carEligibleOn(firstCarPaymentAt)
  const trusted = carTrustComplete(firstCarPaymentAt)
  if (!trusted && !early) {
    return {
      error: eligibleOn
        ? `The ${CAR_TRUST_MONTHS}-month trust period ends ${eligibleOn.toLocaleDateString()}. Tick “provide early” to assign now.`
        : `No car payments yet. Tick “provide early” to assign before the ${CAR_TRUST_MONTHS}-month trust period.`,
    }
  }

  // Reserve the fleet car FIRST (atomic available → assigned) so two admins can't
  // hand the same car out. The same write re-checks the exact value the tier rules
  // were checked against and the 30-day valuation window, so a revaluation or an
  // expiring valuation can't slip in between. Release the car if assigning fails.
  const programValueCents = fleetCar.programValueCents! // checkCarPlacement guarantees a value
  if (!(await markCarAssigned(carId, { programValueCents, now }))) {
    return { error: 'That car was just assigned, revalued or its valuation expired — refresh and try again.' }
  }

  const car = await assignCar({
    tenantId,
    carId,
    vehicle,
    vin: vin || undefined,
    plate: plate || undefined,
    insurance: insurance || undefined,
    notes: notes || undefined,
    early: !trusted,
    tierAtAssignment: fleetCar.tier,
    programValueCentsAtAssignment: programValueCents,
    placementTier: placement.placementTier,
    // Rule 5 override: reason required (checked above) and kept as the audit log.
    override: placement.overridden ? { reason: overrideReason, by: session.name || session.sub, at: now } : undefined,
  })
  if (!car) {
    await markCarAvailable(carId)
    return { error: 'This tenant already has an active car — mark it returned first.' }
  }
  if (placement.overridden) {
    logWarn('car-assignments/override', 'car placed above the tier-placement rule', {
      tenantId,
      carId,
      assignmentId: car.id,
    })
  }

  // Close the tenant's "Request this car" (fulfilled if it was this car). Best effort:
  // the car is already assigned, so a failure here must not undo that.
  try {
    await settleRequestOnAssign(tenantId, carId)
  } catch (err) {
    logError('car-assignments/settle-request', err, { tenantId })
  }

  let emailNote = ''
  try {
    await sendCarAssignedEmail({ to: tenant.email, name: tenant.name, vehicle })
  } catch (err) {
    logError('car-assignments/email', err, { tenantId })
    emailNote = ' (the email failed — let the tenant know directly)'
  }

  revalidateCar(tenantId)
  return { ok: `Car assigned: ${vehicle}${emailNote}.` }
}

export async function returnCarAction(_prev: CarFormState, fd: FormData): Promise<CarFormState> {
  await requireRole('admin', '/admin/login')
  const assignmentId = String(fd.get('assignmentId') ?? '')
  const reason = field(fd, 'reason', MAX_TEXT)
  if (!reason) return { error: 'Give a reason (e.g. stopped paying, left the program).' }

  const car = await getCarAssignment(assignmentId)
  if (!car) return { error: 'Car assignment not found.' }
  if (!(await returnCar(assignmentId, reason))) return { error: 'This car is already marked returned.' }
  // Fleet car goes back on the public catalog (admin can retire it instead from /admin/cars).
  if (car.carId) await markCarAvailable(car.carId)

  revalidateCar(car.tenantId)
  return { ok: `${car.vehicle} marked returned.` }
}
