'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/dal'
import { ObjectId } from 'mongodb'
import { createCar, getCar, updateCar, recordCarValuation } from '@/lib/cars'
import { saveValuationReport, MAX_VALUATION_REPORT_BYTES } from '@/lib/car-valuations'
import { checkUpload } from '@/lib/files'
import { parseDollarsToCents } from '@/lib/tier-rules'
import { carTierLabel } from '@/lib/car-tiers'
import { parseCarForm } from '@/lib/car-input'
import { createCarRequest, closeCarRequest, getCarRequest } from '@/lib/car-requests'
import { getActiveCar } from '@/lib/car-assignments'
import { getCarOffer, linkCarOfferToCar } from '@/lib/car-offers'
import { getTenantByUserId } from '@/lib/tenants'
import { PROGRAMS, programOf } from '@/lib/programs'

/**
 * Car catalog (lib/cars.ts) + "Request this car" (lib/car-requests.ts).
 *
 * SECURITY: Server Actions are public POST endpoints — every action gates with
 * requireRole FIRST. Catalog writes are admin-only. Tenant actions act only on
 * the session's own tenant record (looked up by session.sub, never a posted id).
 */

export type CarEditState =
  { errors?: Record<string, string>; values?: Record<string, string>; message?: string; ok?: boolean } | undefined

export type CarRequestState = { error?: string; ok?: string } | undefined

function revalidateCatalog(carId?: string) {
  revalidatePath('/cars')
  revalidatePath('/admin/cars')
  if (carId) {
    revalidatePath(`/cars/${carId}`)
    revalidatePath(`/admin/cars/${carId}`)
  }
}

// ---- Admin: catalog ---------------------------------------------------------

export async function createCarAction(_prev: CarEditState, fd: FormData): Promise<CarEditState> {
  await requireRole('admin', '/admin/login')
  const parsed = parseCarForm(fd)
  if (!parsed.ok) return { errors: parsed.errors, values: parsed.values, message: 'Fix the highlighted fields.' }

  // From a dealer offer: it must be RECEIVED (program owns the car) and not already
  // turned into a car — otherwise drop the link rather than double-list one offer.
  const offerId = parsed.input.source?.offerId
  if (offerId) {
    const offer = await getCarOffer(offerId)
    if (!offer || offer.status !== 'received' || offer.carId) {
      return { values: parsed.values, message: 'That dealer offer isn’t received yet or was already added as a car.' }
    }
  }

  const car = await createCar(parsed.input)
  if (offerId) {
    await linkCarOfferToCar(offerId, car.id)
    revalidatePath('/admin/car-offers')
  }
  revalidateCatalog(car.id)
  redirect(`/admin/cars/${car.id}`)
}

export async function updateCarAction(_prev: CarEditState, fd: FormData): Promise<CarEditState> {
  await requireRole('admin', '/admin/login')
  const id = String(fd.get('id') ?? '')
  const existing = await getCar(id)
  if (!existing) return { message: 'Car not found.' }
  // An assigned car's status is owned by assign/return — the form just keeps it.
  const parsed = parseCarForm(fd, { keepAssigned: existing.status === 'assigned' })
  if (!parsed.ok) return { errors: parsed.errors, values: parsed.values, message: 'Fix the highlighted fields.' }
  const res = await updateCar(id, parsed.input)
  if (res === 'not_found') return { message: 'Car not found.' }
  if (res === 'bad_status') return { message: 'Assigned cars change status only by returning them on the tenant page.' }
  revalidateCatalog(id)
  return { ok: true }
}

// ---- Admin: third-party valuations (tiers, docs/plans/tiers.md) ------------

export type CarValuationState = { error?: string; ok?: string } | undefined

const VALUATION_ERRORS = {
  missing: '',
  'too-big': 'That report is over 4 MB — upload a smaller PDF or image.',
  'bad-type': 'Reports must be a PDF, JPEG, PNG or WebP file.',
} as const

/**
 * Record a valuation. The value becomes the car's program value (if it's the
 * newest) and its tier is re-derived on the server — the form's preview is
 * never trusted.
 */
export async function recordCarValuationAction(_prev: CarValuationState, fd: FormData): Promise<CarValuationState> {
  const session = await requireRole('admin', '/admin/login')
  const carId = String(fd.get('carId') ?? '')
  const provider = String(fd.get('provider') ?? '').trim()
  const dateRaw = String(fd.get('valuedAt') ?? '').trim()
  const valueCents = parseDollarsToCents(String(fd.get('value') ?? ''))

  const car = await getCar(carId)
  if (!car) return { error: 'Car not found.' }
  if (provider.length < 2 || provider.length > 100) return { error: 'Enter who valued the car (e.g. Kelley Blue Book).' }

  // yyyy-mm-dd → UTC midnight. Must be a real past-or-today date.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateRaw)) return { error: 'Enter the valuation date.' }
  const valuedAt = new Date(`${dateRaw}T00:00:00.000Z`)
  if (Number.isNaN(valuedAt.getTime()) || valuedAt.getUTCFullYear() < 2000) return { error: 'Enter a valid valuation date.' }
  if (valuedAt.getTime() > Date.now()) return { error: 'The valuation date can’t be in the future.' }

  // Any valid amount gets a tier: car tier 5 is open-ended ("$30,001+"). Rule 1
  // (≤ 12× the tenant's verified income) is checked when the car is assigned.
  if (typeof valueCents !== 'number' || valueCents <= 0) return { error: 'Enter the valuation in dollars.' }

  // Optional report file: checked by its BYTES, then stored encrypted (never a public URL).
  const file = fd.get('report')
  const valuationId = new ObjectId().toString()
  let hasReport = false
  if (file instanceof File && file.size > 0) {
    const checked = await checkUpload(file, MAX_VALUATION_REPORT_BYTES)
    if (!checked.ok) return { error: VALUATION_ERRORS[checked.error] || 'Upload a report file.' }
    await saveValuationReport(carId, valuationId, checked)
    hasReport = true
  }

  const res = await recordCarValuation(carId, {
    id: valuationId,
    provider,
    valuedAt,
    valueCents,
    enteredBy: session.name || session.sub,
    hasReport,
  })
  if (!res.ok) return { error: 'Could not record the valuation — refresh and try again.' }

  revalidateCatalog(carId) // admin tenant pages are dynamic (session cookie), so they re-read the new tier
  const change =
    res.oldTier === undefined
      ? `now ${carTierLabel(res.newTier)}`
      : res.oldTier === res.newTier
        ? `still ${carTierLabel(res.newTier)}`
        : `${carTierLabel(res.oldTier)} → ${carTierLabel(res.newTier)}`
  return { ok: `Valuation recorded — ${change}.` }
}

// ---- Tenant: request a car -------------------------------------------------

export async function requestCarAction(_prev: CarRequestState, fd: FormData): Promise<CarRequestState> {
  const session = await requireRole('tenant', '/tenants/login')
  const carId = String(fd.get('carId') ?? '')

  const tenant = await getTenantByUserId(session.sub)
  if (!tenant) return { error: 'No tenant application found.' }
  if (PROGRAMS[programOf(tenant)].carRate === 0) {
    return { error: 'Requesting a car is for car program members. Ask to change your program from your tenant portal.' }
  }
  if (tenant.status !== 'approved') return { error: 'Your application must be approved before you can request a car.' }
  if (await getActiveCar(tenant.id)) return { error: 'You already have a program car.' }

  const car = await getCar(carId)
  if (!car || car.status !== 'available') return { error: 'That car isn’t available any more.' }

  const req = await createCarRequest(tenant.id, carId)
  if (!req)
    return { error: 'You already have a car request. Withdraw it from your tenant portal to pick a different car.' }

  revalidatePath(`/cars/${carId}`)
  revalidatePath('/tenants')
  revalidatePath('/admin/cars')
  return { ok: 'Request sent. Our team will be in touch once your trust period is complete.' }
}

/** Tenant withdraws their own pending request (scoped by tenant id in the update). */
export async function withdrawCarRequestAction(fd: FormData): Promise<void> {
  const session = await requireRole('tenant', '/tenants/login')
  const tenant = await getTenantByUserId(session.sub)
  if (!tenant) return
  await closeCarRequest(String(fd.get('requestId') ?? ''), 'withdrawn', tenant.id)
  revalidatePath('/tenants')
  revalidatePath('/admin/cars')
}

/** Admin declines a pending request (fulfilment happens automatically on assignment). */
export async function declineCarRequestAction(fd: FormData): Promise<void> {
  await requireRole('admin', '/admin/login')
  const req = await getCarRequest(String(fd.get('requestId') ?? ''))
  if (!req) return
  await closeCarRequest(req.id, 'declined')
  revalidatePath('/admin/cars')
  revalidatePath(`/admin/tenants/${req.tenantId}`)
  revalidatePath('/tenants')
}
