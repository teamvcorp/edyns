import 'server-only'

import { ObjectId, type Collection } from 'mongodb'
import { getDb, withoutNulls } from './mongodb'

/**
 * Dealer partner CAR OFFERS. A dealer (partner with partnerType 'dealer',
 * lib/users.ts) offers a car to the program, either to DONATE it (to the
 * nonprofit partner, The Von Der Becke Academy Corp) or to SELL it at a discount.
 *
 *   pending ──► accepted ──► received ──► (admin adds it to the catalog → carId)
 *          └─► declined
 *   pending ──► withdrawn (by the dealer)
 *
 * The program must OWN a car before it is listed, so only a RECEIVED offer can
 * become a catalog car (app/admin/cars/new?offer=…).
 *
 * NOT automated (ops/legal): payment to the dealer for purchased cars happens
 * outside the app (we record the agreed price); donated vehicles valued over $500
 * need IRS Form 1098-C from the nonprofit within 30 days — the app only tracks.
 */

export type CarOfferKind = 'donate' | 'sell'
export type CarOfferStatus = 'pending' | 'accepted' | 'declined' | 'received' | 'withdrawn'

export interface CarOfferInput {
  kind: CarOfferKind
  year: number
  make: string
  model: string
  trim?: string
  color?: string
  mileage?: number
  vin?: string
  /** Condition, history, title status — free text from the dealer. */
  details?: string
  /** Sell offers: dealer's asking price in cents. */
  askingPriceCents?: number
  photos: string[]
}

interface CarOfferDoc extends CarOfferInput {
  _id: ObjectId
  partnerId: ObjectId
  status: CarOfferStatus
  /** Note from the admin to the dealer (shown in the dealer portal). */
  adminNote?: string
  /** Price the program agreed to pay (sell offers), cents. */
  agreedPriceCents?: number
  /** Catalog car created from this offer. */
  carId?: ObjectId
  createdAt: Date
  decidedAt?: Date
  receivedAt?: Date
}

export type CarOffer = Omit<CarOfferDoc, '_id' | 'partnerId' | 'carId'> & {
  id: string
  partnerId: string
  carId?: string
}

let indexReady: Promise<unknown> | undefined

async function offersCollection(): Promise<Collection<CarOfferDoc>> {
  const db = await getDb()
  const col = db.collection<CarOfferDoc>('carOffers')
  indexReady ??= Promise.all([
    col.createIndex({ partnerId: 1, createdAt: -1 }),
    col.createIndex({ status: 1, createdAt: 1 }),
  ]).catch((err) => {
    indexReady = undefined
    throw err
  })
  await indexReady
  return col
}

function toOffer(d: CarOfferDoc): CarOffer {
  const { _id, partnerId, carId, ...rest } = withoutNulls(d)
  return { ...rest, id: _id.toString(), partnerId: partnerId.toString(), carId: carId?.toString() }
}

export async function createCarOffer(partnerId: string, input: CarOfferInput): Promise<CarOffer | null> {
  if (!ObjectId.isValid(partnerId)) return null
  const col = await offersCollection()
  const doc: CarOfferDoc = {
    ...input,
    _id: new ObjectId(),
    partnerId: new ObjectId(partnerId),
    status: 'pending',
    createdAt: new Date(),
  }
  await col.insertOne(doc)
  return toOffer(doc)
}

export async function getCarOffer(id: string): Promise<CarOffer | null> {
  if (!ObjectId.isValid(id)) return null
  const col = await offersCollection()
  const doc = await col.findOne({ _id: new ObjectId(id) })
  return doc ? toOffer(doc) : null
}

export async function listCarOffersByPartner(partnerId: string): Promise<CarOffer[]> {
  if (!ObjectId.isValid(partnerId)) return []
  const col = await offersCollection()
  const docs = await col
    .find({ partnerId: new ObjectId(partnerId) })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray()
  return docs.map(toOffer)
}

export async function listAllCarOffers(): Promise<CarOffer[]> {
  const col = await offersCollection()
  const docs = await col.find({}).sort({ createdAt: -1 }).limit(500).toArray()
  return docs.map(toOffer)
}

export async function countPendingCarOffers(): Promise<number> {
  const col = await offersCollection()
  return col.countDocuments({ status: 'pending' })
}

/** Atomic status move: only succeeds from `from`. Optional partner scope for dealer-side changes. */
async function moveOffer(
  id: string,
  from: CarOfferStatus,
  set: Partial<Omit<CarOfferDoc, '_id' | 'partnerId'>>,
  partnerId?: string,
): Promise<boolean> {
  if (!ObjectId.isValid(id) || (partnerId !== undefined && !ObjectId.isValid(partnerId))) return false
  const col = await offersCollection()
  const filter: Record<string, unknown> = { _id: new ObjectId(id), status: from }
  if (partnerId) filter.partnerId = new ObjectId(partnerId)
  const res = await col.updateOne(filter, { $set: set })
  return res.modifiedCount === 1
}

export function acceptCarOffer(id: string, opts: { note?: string; agreedPriceCents?: number }) {
  return moveOffer(id, 'pending', {
    status: 'accepted',
    adminNote: opts.note,
    agreedPriceCents: opts.agreedPriceCents,
    decidedAt: new Date(),
  })
}

export function declineCarOffer(id: string, note?: string) {
  return moveOffer(id, 'pending', { status: 'declined', adminNote: note, decidedAt: new Date() })
}

/** Car physically received and title in the program's (or nonprofit's) name. */
export function markCarOfferReceived(id: string) {
  return moveOffer(id, 'accepted', { status: 'received', receivedAt: new Date() })
}

/** Dealer withdraws their own pending offer. */
export function withdrawCarOffer(id: string, partnerId: string) {
  return moveOffer(id, 'pending', { status: 'withdrawn', decidedAt: new Date() }, partnerId)
}

/** Record the catalog car made from a received offer (once only). */
export async function linkCarOfferToCar(offerId: string, carId: string): Promise<boolean> {
  if (!ObjectId.isValid(offerId) || !ObjectId.isValid(carId)) return false
  const col = await offersCollection()
  const res = await col.updateOne(
    { _id: new ObjectId(offerId), status: 'received', carId: { $exists: false } },
    { $set: { carId: new ObjectId(carId) } },
  )
  return res.modifiedCount === 1
}
