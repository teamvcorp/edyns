'use server'

import { revalidatePath } from 'next/cache'
import { requireRole } from '@/lib/dal'
import { findPartnerById } from '@/lib/users'
import { parseBlobUrlList } from '@/lib/property-input'
import {
  createCarOffer,
  withdrawCarOffer,
  acceptCarOffer,
  declineCarOffer,
  markCarOfferReceived,
  getCarOffer,
  type CarOfferInput,
} from '@/lib/car-offers'

/**
 * Dealer car offers (lib/car-offers.ts).
 *
 * SECURITY:
 *  - Dealer actions: requireRole('partner') AND the account's partnerType must be
 *    'dealer' — read from the DB (findPartnerById), never from the cookie/form.
 *    Offers are always created for / scoped to session.sub.
 *  - Admin actions: requireRole('admin'). Status moves are atomic (only from the
 *    expected status), so double-submits / two admins can't skip a step.
 */

export type CarOfferFormState =
  { errors?: Record<string, string>; values?: Record<string, string>; message?: string; ok?: string } | undefined

const FIELDS = [
  'kind',
  'year',
  'make',
  'model',
  'trim',
  'color',
  'mileage',
  'vin',
  'details',
  'askingPrice',
  'photos',
] as const

async function requireDealer() {
  const session = await requireRole('partner', '/partners/login')
  const partner = await findPartnerById(session.sub)
  if (!partner || partner.partnerType !== 'dealer') return null
  return partner
}

function revalidateOffers() {
  revalidatePath('/partners/cars')
  revalidatePath('/admin/car-offers')
  revalidatePath('/admin/cars')
}

export async function submitCarOfferAction(_prev: CarOfferFormState, fd: FormData): Promise<CarOfferFormState> {
  const dealer = await requireDealer()
  if (!dealer) return { message: 'Only dealer partner accounts can offer cars.' }

  const values: Record<string, string> = {}
  for (const f of FIELDS) values[f] = String(fd.get(f) ?? '').trim()
  const errors: Record<string, string> = {}

  const kind = values.kind === 'donate' || values.kind === 'sell' ? values.kind : null
  if (!kind) errors.kind = 'Choose donate or sell.'
  const maxYear = new Date().getFullYear() + 1
  const year = Number(values.year)
  if (!Number.isInteger(year) || year < 1980 || year > maxYear) errors.year = `Enter the model year (1980–${maxYear}).`
  if (!values.make || values.make.length > 60) errors.make = 'Enter the make.'
  if (!values.model || values.model.length > 60) errors.model = 'Enter the model.'
  const mileage = values.mileage === '' ? undefined : Number(values.mileage)
  if (mileage !== undefined && (!Number.isInteger(mileage) || mileage < 0 || mileage > 1_000_000))
    errors.mileage = 'Mileage must be a whole number.'
  // VINs are 17 characters (post-1981); allow blank, require the right shape if given.
  const vin = values.vin.toUpperCase()
  if (vin && !/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) errors.vin = 'A VIN is 17 letters/numbers (no I, O or Q).'
  let askingPriceCents: number | undefined
  if (kind === 'sell') {
    const price = Number(values.askingPrice)
    if (!values.askingPrice || !Number.isFinite(price) || price <= 0 || price > 500_000)
      errors.askingPrice = 'Enter your asking price in dollars.'
    else askingPriceCents = Math.round(price * 100)
  }
  const photos = parseBlobUrlList(values.photos, 12)
  if (photos.length === 0) errors.photos = 'Add at least one photo.'

  if (Object.keys(errors).length > 0) return { errors, values, message: 'Fix the highlighted fields.' }

  const input: CarOfferInput = {
    kind: kind!,
    year,
    make: values.make,
    model: values.model,
    trim: values.trim.slice(0, 60) || undefined,
    color: values.color.slice(0, 40) || undefined,
    mileage,
    vin: vin || undefined,
    details: values.details.slice(0, 2000) || undefined,
    askingPriceCents,
    photos,
  }
  await createCarOffer(dealer.id, input)
  revalidateOffers()
  return { ok: 'Offer sent. We’ll review it and reply here.' }
}

/** Dealer withdraws their own pending offer (scoped to session.sub in the update). */
export async function withdrawCarOfferAction(fd: FormData): Promise<void> {
  const dealer = await requireDealer()
  if (!dealer) return
  await withdrawCarOffer(String(fd.get('offerId') ?? ''), dealer.id)
  revalidateOffers()
}

// ---- Admin ------------------------------------------------------------------

const note = (fd: FormData) =>
  String(fd.get('note') ?? '')
    .trim()
    .slice(0, 500) || undefined

export async function acceptCarOfferAction(fd: FormData): Promise<void> {
  await requireRole('admin', '/admin/login')
  const id = String(fd.get('offerId') ?? '')
  const offer = await getCarOffer(id)
  if (!offer) return
  // Sell offers: the agreed price (defaults to the dealer's asking price).
  let agreedPriceCents: number | undefined
  if (offer.kind === 'sell') {
    const raw = String(fd.get('agreedPrice') ?? '').trim()
    const price = raw === '' ? NaN : Number(raw)
    agreedPriceCents =
      Number.isFinite(price) && price > 0 && price <= 500_000 ? Math.round(price * 100) : offer.askingPriceCents
  }
  await acceptCarOffer(id, { note: note(fd), agreedPriceCents })
  revalidateOffers()
}

export async function declineCarOfferAction(fd: FormData): Promise<void> {
  await requireRole('admin', '/admin/login')
  await declineCarOffer(String(fd.get('offerId') ?? ''), note(fd))
  revalidateOffers()
}

/** The car arrived and the title is in the program's / nonprofit's name. */
export async function markCarOfferReceivedAction(fd: FormData): Promise<void> {
  await requireRole('admin', '/admin/login')
  await markCarOfferReceived(String(fd.get('offerId') ?? ''))
  revalidateOffers()
}
