import 'server-only'

import { ObjectId, type Collection } from 'mongodb'
import { getDb, withoutNulls } from './mongodb'
import { carTierForValue, valuationCutoff } from './tier-rules'

/**
 * Car program FLEET — cars the program OWNS (edynsgate, or its nonprofit partner
 * The Von Der Becke Academy Corp for donated cars). Only admins add cars, and only
 * once the program owns them (bought from / donated by a dealer partner, see
 * lib/car-offers.ts, or acquired another way).
 *
 * Lifecycle:
 *   draft ──► available ──► assigned ──► available (returned) ... ──► retired
 *   - draft:     being prepared (e.g. just converted from a dealer offer); NOT public
 *   - available: listed on the public /cars page; tenants can request it
 *   - assigned:  in use by a tenant (lib/car-assignments.ts); hidden from /cars
 *   - retired:   sold / scrapped / no longer in the program; hidden
 *
 * The available ⇄ assigned flips are ATOMIC (conditional updateOne) so two admins
 * can never hand the same car to two tenants.
 *
 * Privacy: VIN, plate, acquisition details, program value and valuations are
 * ADMIN-ONLY. Public pages must read cars through toPublicCar(), never pass a
 * raw Car to the browser.
 *
 * Tiers (docs/plans/tiers.md): a car's tier comes ONLY from its latest
 * third-party valuation (recordCarValuation), never from make/model/body type.
 * Assignment needs a valuation within VALUATION_MAX_AGE_DAYS — enforced inside
 * the atomic markCarAssigned write.
 */

import type { CarStatus, Transmission, Fuel } from './car-options'
export { CAR_STATUSES, TRANSMISSIONS, FUELS, FUEL_LABELS } from './car-options'
export type { CarStatus, Transmission, Fuel } from './car-options'

/** How the program came to own the car (admin-only). */
export type CarSource = {
  kind: 'donated' | 'purchased' | 'other'
  /** Dealer offer this car came from (lib/car-offers.ts), if any. */
  offerId?: string
  /** Agreed purchase price in cents (purchased cars). */
  priceCents?: number
}

/** Fields an admin edits on the car form (lib/car-input.ts parses these). */
export interface CarInput {
  year: number
  make: string
  model: string
  trim?: string
  color?: string
  mileage?: number
  seats?: number
  transmission?: Transmission
  fuel?: Fuel
  description?: string
  thumbnailUrl?: string
  galleryUrls: string[]
  status: CarStatus
  vin?: string
  plate?: string
  source?: CarSource
}

/**
 * One third-party valuation (rule 3 + "car valuation", docs/plans/tiers.md).
 * ADMIN-ONLY. A valuation is taken at EVERY assignment; the newest one (by
 * valuedAt) sets the car's program value and tier. The optional report file is
 * stored encrypted in lib/car-valuations.ts (never on public storage).
 */
export type CarValuation = {
  id: string
  /** Who valued it, e.g. "Kelley Blue Book", "NADA", "dealer appraisal". */
  provider: string
  /** Date of the valuation itself (not when it was typed in). */
  valuedAt: Date
  valueCents: number
  /** Car tier this value maps to (lib/tier-rules.ts carTierForValue). */
  tier: number
  /** Session name of the admin who recorded it (admin login is shared today — see CODEMAP §6). */
  enteredBy: string
  enteredAt: Date
  hasReport: boolean
}

type CarValuationDoc = Omit<CarValuation, 'id'> & { _id: ObjectId }

/** Tier fields are written ONLY by recordCarValuation — never by the car form. */
type CarTierFields = {
  /** ADMIN-ONLY. = the latest valuation's value exactly (rule 3). */
  programValueCents?: number
  /** Derived from programValueCents (0–5). */
  tier?: number
  /** valuedAt of the latest valuation — the 30-day freshness check reads this. */
  lastValuedAt?: Date
}

interface CarDoc extends Omit<CarInput, 'source'>, CarTierFields {
  _id: ObjectId
  source?: Omit<CarSource, 'offerId'> & { offerId?: ObjectId }
  valuations?: CarValuationDoc[]
  createdAt: Date
  updatedAt: Date
}

/** Admin shape (admin pages only — use toPublicCar for anything public). */
export type Car = CarInput &
  CarTierFields & { id: string; valuations: CarValuation[]; createdAt: Date; updatedAt: Date }

/**
 * What anyone on the internet may see. No VIN, plate, acquisition details,
 * program value or valuations — only the tier NUMBER ("Car tier 2", no dollars).
 */
export type PublicCar = Pick<
  Car,
  | 'id'
  | 'year'
  | 'make'
  | 'model'
  | 'trim'
  | 'color'
  | 'mileage'
  | 'seats'
  | 'transmission'
  | 'fuel'
  | 'description'
  | 'thumbnailUrl'
  | 'galleryUrls'
  | 'tier'
>

let indexReady: Promise<unknown> | undefined

async function carsCollection(): Promise<Collection<CarDoc>> {
  const db = await getDb()
  const col = db.collection<CarDoc>('cars')
  indexReady ??= Promise.all([col.createIndex({ status: 1, createdAt: -1 })]).catch((err) => {
    indexReady = undefined
    throw err
  })
  await indexReady
  return col
}

function toCar(doc: CarDoc): Car {
  const { _id, source, valuations, ...rest } = withoutNulls(doc)
  return {
    ...rest,
    id: _id.toString(),
    source: source ? withoutNulls({ ...source, offerId: source.offerId?.toString() }) : undefined,
    // Newest first for display.
    valuations: (valuations ?? [])
      .map(({ _id: vid, ...v }) => ({ ...v, id: vid.toString() }))
      .sort((a, b) => new Date(b.valuedAt).getTime() - new Date(a.valuedAt).getTime()),
  }
}

function toDocSource(source: CarSource | undefined): CarDoc['source'] {
  if (!source) return undefined
  return {
    ...source,
    offerId: source.offerId && ObjectId.isValid(source.offerId) ? new ObjectId(source.offerId) : undefined,
  }
}

/** Explicit allow-list copy — new admin-only fields can never leak by accident. */
export function toPublicCar(car: Car): PublicCar {
  return {
    id: car.id,
    year: car.year,
    make: car.make,
    model: car.model,
    trim: car.trim,
    color: car.color,
    mileage: car.mileage,
    seats: car.seats,
    transmission: car.transmission,
    fuel: car.fuel,
    description: car.description,
    thumbnailUrl: car.thumbnailUrl,
    galleryUrls: car.galleryUrls,
    tier: car.tier,
  }
}

/** "2019 Honda Civic LX" — used in lists, emails, and the assignment record. */
export function carTitle(car: Pick<Car, 'year' | 'make' | 'model' | 'trim'>): string {
  return [car.year, car.make, car.model, car.trim].filter(Boolean).join(' ')
}

export async function createCar(input: CarInput): Promise<Car> {
  const col = await carsCollection()
  const now = new Date()
  const doc: CarDoc = {
    ...input,
    source: toDocSource(input.source),
    _id: new ObjectId(),
    createdAt: now,
    updatedAt: now,
  }
  await col.insertOne(doc)
  return toCar(doc)
}

/**
 * Admin edit. `assigned` is controlled ONLY by assign/return (so the fleet and the
 * assignment records can't disagree): an assigned car keeps its status, and the
 * form can't set a car to assigned.
 */
export async function updateCar(id: string, input: CarInput): Promise<'ok' | 'not_found' | 'bad_status'> {
  if (!ObjectId.isValid(id)) return 'not_found'
  const col = await carsCollection()
  const existing = await col.findOne({ _id: new ObjectId(id) })
  if (!existing) return 'not_found'
  if (input.status === 'assigned' && existing.status !== 'assigned') return 'bad_status'
  if (existing.status === 'assigned' && input.status !== 'assigned') return 'bad_status'
  // Keep the original acquisition record unless the form supplied one.
  const source = input.source ? toDocSource(input.source) : existing.source
  await col.updateOne({ _id: existing._id }, { $set: { ...input, source, updatedAt: new Date() } })
  return 'ok'
}

export async function getCar(id: string): Promise<Car | null> {
  if (!ObjectId.isValid(id)) return null
  const col = await carsCollection()
  const doc = await col.findOne({ _id: new ObjectId(id) })
  return doc ? toCar(doc) : null
}

/** Admin list — everything, newest first. */
export async function listAllCars(): Promise<Car[]> {
  const col = await carsCollection()
  const docs = await col.find({}).sort({ createdAt: -1 }).limit(500).toArray()
  return docs.map(toCar)
}

/** Public catalog: available cars only. */
export async function listAvailableCars(): Promise<Car[]> {
  const col = await carsCollection()
  const docs = await col.find({ status: 'available' }).sort({ createdAt: -1 }).limit(200).toArray()
  return docs.map(toCar)
}

export async function countCarsByStatus(): Promise<Record<CarStatus, number>> {
  const col = await carsCollection()
  const rows = await col
    .aggregate<{ _id: CarStatus; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }])
    .toArray()
  const out: Record<CarStatus, number> = { draft: 0, available: 0, assigned: 0, retired: 0 }
  for (const r of rows) if (r._id in out) out[r._id] = r.n
  return out
}

/**
 * Record a third-party valuation (admin-only caller). The history entry is
 * always appended; the car's programValueCents / tier / lastValuedAt follow the
 * NEWEST valuation by valuedAt — so typing in an older report later doesn't
 * roll the value back. Both writes are conditional single-document updates.
 * Returns the car's tier before and after (the UI shows old → new).
 */
export async function recordCarValuation(
  carId: string,
  v: Omit<CarValuation, 'id' | 'enteredAt' | 'tier' | 'hasReport'> & { id: string; hasReport: boolean },
): Promise<{ ok: true; oldTier?: number; newTier?: number } | { ok: false }> {
  if (!ObjectId.isValid(carId) || !ObjectId.isValid(v.id)) return { ok: false }
  const tier = carTierForValue(v.valueCents)
  if (tier === null) return { ok: false } // invalid amount only — tier 5 is open-ended
  const col = await carsCollection()
  const before = await col.findOne({ _id: new ObjectId(carId) }, { projection: { tier: 1 } })
  if (!before) return { ok: false }
  const entry: CarValuationDoc = {
    _id: new ObjectId(v.id),
    provider: v.provider,
    valuedAt: v.valuedAt,
    valueCents: v.valueCents,
    tier,
    enteredBy: v.enteredBy,
    enteredAt: new Date(),
    hasReport: v.hasReport,
  }
  await col.updateOne({ _id: before._id }, { $push: { valuations: entry }, $set: { updatedAt: new Date() } })
  // Becomes the car's current value only if it's the newest valuation.
  await col.updateOne(
    // `$type: 'date'` absent/null both fail the $lte branch, so { $not: { $type: 'date' } } covers "never valued".
    { _id: before._id, $or: [{ lastValuedAt: { $not: { $type: 'date' } } }, { lastValuedAt: { $lte: v.valuedAt } }] },
    { $set: { programValueCents: v.valueCents, tier, lastValuedAt: v.valuedAt } },
  )
  const after = await col.findOne({ _id: before._id }, { projection: { tier: 1 } })
  return { ok: true, oldTier: before.tier ?? undefined, newTier: after?.tier ?? undefined }
}

/**
 * ATOMICALLY reserve an available car for an assignment (available → assigned).
 *
 * The filter re-checks, inside the same single-document write, everything the
 * action validated: the car is still available, still carries EXACTLY the
 * program value the tier rules were checked against (a revaluation in between
 * fails the reserve), and that value comes from a valuation within
 * VALUATION_MAX_AGE_DAYS (lib/programs.ts). False → taken, revalued or stale.
 */
export async function markCarAssigned(
  id: string,
  checked: { programValueCents: number; now: Date },
): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false
  const col = await carsCollection()
  const res = await col.updateOne(
    {
      _id: new ObjectId(id),
      status: 'available',
      programValueCents: checked.programValueCents,
      lastValuedAt: { $gte: valuationCutoff(checked.now), $lte: checked.now },
    },
    { $set: { status: 'assigned', updatedAt: new Date() } },
  )
  return res.modifiedCount === 1
}

/** Car came back (or an assignment failed after reserving): assigned → available. */
export async function markCarAvailable(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false
  const col = await carsCollection()
  const res = await col.updateOne(
    { _id: new ObjectId(id), status: 'assigned' },
    { $set: { status: 'available', updatedAt: new Date() } },
  )
  return res.modifiedCount === 1
}
