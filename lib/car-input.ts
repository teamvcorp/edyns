import 'server-only'

import {
  CAR_STATUSES,
  FUELS,
  TRANSMISSIONS,
  type CarInput,
  type CarSource,
  type CarStatus,
  type Fuel,
  type Transmission,
} from './cars'
import { isBlobImageUrl, parseBlobUrlList } from './property-input'

/**
 * Parse + validate the admin car form (create and edit share it, so the rules
 * can't drift). Admin-only callers — the actions gate with requireRole('admin').
 *
 * `assigned` is never accepted from the form: only assign/return change it
 * (see updateCar in lib/cars.ts). An assigned car posts its current status back
 * via the hidden `keepAssigned` flag the edit form renders.
 */

export type CarFormValues = Record<string, string>
export type CarParseResult =
  | { ok: false; errors: Record<string, string>; values: CarFormValues }
  | { ok: true; values: CarFormValues; input: CarInput }

const FIELDS = [
  'year',
  'make',
  'model',
  'trim',
  'color',
  'mileage',
  'seats',
  'transmission',
  'fuel',
  'description',
  'thumbnailUrl',
  'galleryUrls',
  'status',
  'vin',
  'plate',
  'sourceKind',
  'sourcePrice',
  'offerId',
] as const

const SOURCE_KINDS: CarSource['kind'][] = ['donated', 'purchased', 'other']

/** Whole number in [min, max], or null when blank/invalid. */
function int(v: string, min: number, max: number): number | null {
  if (v === '') return null
  const n = Number(v)
  return Number.isInteger(n) && n >= min && n <= max ? n : null
}

export function parseCarForm(formData: FormData, opts: { keepAssigned?: boolean } = {}): CarParseResult {
  const values: CarFormValues = {}
  for (const f of FIELDS) values[f] = String(formData.get(f) ?? '').trim()
  const errors: Record<string, string> = {}

  const maxYear = new Date().getFullYear() + 1
  const year = int(values.year, 1980, maxYear)
  if (year === null) errors.year = `Enter the model year (1980–${maxYear}).`
  if (!values.make || values.make.length > 60) errors.make = 'Enter the make (e.g. Honda).'
  if (!values.model || values.model.length > 60) errors.model = 'Enter the model (e.g. Civic).'

  const mileage = int(values.mileage, 0, 1_000_000)
  if (values.mileage && mileage === null) errors.mileage = 'Mileage must be a whole number.'
  const seats = int(values.seats, 1, 15)
  if (values.seats && seats === null) errors.seats = 'Seats must be between 1 and 15.'

  const transmission = (TRANSMISSIONS as readonly string[]).includes(values.transmission)
    ? (values.transmission as Transmission)
    : undefined
  const fuel = (FUELS as readonly string[]).includes(values.fuel) ? (values.fuel as Fuel) : undefined

  let status: CarStatus
  if (opts.keepAssigned) {
    status = 'assigned'
  } else {
    status = values.status as CarStatus
    if (!(CAR_STATUSES as readonly string[]).includes(status) || status === 'assigned') {
      errors.status = 'Choose draft, available, or retired.'
    }
  }

  const thumbnailUrl = isBlobImageUrl(values.thumbnailUrl) ? values.thumbnailUrl : undefined
  const galleryUrls = parseBlobUrlList(values.galleryUrls)
  // A public listing without a photo looks broken — require one before going live.
  if (status === 'available' && !thumbnailUrl) errors.thumbnailUrl = 'Add a main photo before listing the car.'

  // Acquisition (admin-only record).
  let source: CarSource | undefined
  if (values.sourceKind) {
    if (!(SOURCE_KINDS as string[]).includes(values.sourceKind)) {
      errors.sourceKind = 'Choose how the car was acquired.'
    } else {
      const price = values.sourcePrice === '' ? null : Number(values.sourcePrice)
      if (price !== null && (!Number.isFinite(price) || price < 0 || price > 500_000)) {
        errors.sourcePrice = 'Enter the price in dollars.'
      }
      source = {
        kind: values.sourceKind as CarSource['kind'],
        offerId: values.offerId || undefined,
        priceCents: price !== null && Number.isFinite(price) ? Math.round(price * 100) : undefined,
      }
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors, values }

  const opt = (v: string, max: number) => (v ? v.slice(0, max) : undefined)
  return {
    ok: true,
    values,
    input: {
      year: year!,
      make: values.make,
      model: values.model,
      trim: opt(values.trim, 60),
      color: opt(values.color, 40),
      mileage: mileage ?? undefined,
      seats: seats ?? undefined,
      transmission,
      fuel,
      description: opt(values.description, 2000),
      thumbnailUrl,
      galleryUrls,
      status,
      vin: opt(values.vin.toUpperCase(), 32),
      plate: opt(values.plate.toUpperCase(), 16),
      source,
    },
  }
}
