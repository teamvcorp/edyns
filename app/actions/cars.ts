'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/dal'
import { createCar, getCar, updateCar } from '@/lib/cars'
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
