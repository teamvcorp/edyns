import 'server-only'

import { ObjectId, MongoServerError, type Collection } from 'mongodb'
import { getDb } from './mongodb'

/**
 * "Request this car" — an enrolled car-program tenant asks for a specific car
 * from the public catalog (lib/cars.ts). The admin still decides: assigning the
 * car (after the trust period, app/actions/car-assignments.ts) marks the request
 * fulfilled; the admin can also decline it, and the tenant can withdraw it.
 *
 *   pending ──► fulfilled | declined | withdrawn
 *
 * At most ONE pending request per tenant — enforced by a partial unique index
 * (not just an app-level check), so double-clicks can't create two.
 */

export type CarRequestStatus = 'pending' | 'fulfilled' | 'declined' | 'withdrawn'

interface CarRequestDoc {
  _id: ObjectId
  tenantId: ObjectId
  carId: ObjectId
  status: CarRequestStatus
  createdAt: Date
  decidedAt?: Date
}

export type CarRequest = {
  id: string
  tenantId: string
  carId: string
  status: CarRequestStatus
  createdAt: Date
  decidedAt?: Date
}

let indexReady: Promise<unknown> | undefined

async function requestsCollection(): Promise<Collection<CarRequestDoc>> {
  const db = await getDb()
  const col = db.collection<CarRequestDoc>('carRequests')
  indexReady ??= Promise.all([
    col.createIndex({ status: 1, createdAt: 1 }),
    col.createIndex(
      { tenantId: 1 },
      { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_car_request_per_tenant' },
    ),
  ]).catch((err) => {
    indexReady = undefined
    throw err
  })
  await indexReady
  return col
}

function toRequest(d: CarRequestDoc): CarRequest {
  return {
    id: d._id.toString(),
    tenantId: d.tenantId.toString(),
    carId: d.carId.toString(),
    status: d.status,
    createdAt: d.createdAt,
    decidedAt: d.decidedAt,
  }
}

/** Create a pending request. Returns null when the tenant already has one pending. */
export async function createCarRequest(tenantId: string, carId: string): Promise<CarRequest | null> {
  if (!ObjectId.isValid(tenantId) || !ObjectId.isValid(carId)) return null
  const col = await requestsCollection()
  const doc: CarRequestDoc = {
    _id: new ObjectId(),
    tenantId: new ObjectId(tenantId),
    carId: new ObjectId(carId),
    status: 'pending',
    createdAt: new Date(),
  }
  try {
    await col.insertOne(doc)
    return toRequest(doc)
  } catch (err) {
    if (err instanceof MongoServerError && err.code === 11000) return null
    throw err
  }
}

export async function getPendingCarRequest(tenantId: string): Promise<CarRequest | null> {
  if (!ObjectId.isValid(tenantId)) return null
  const col = await requestsCollection()
  const doc = await col.findOne({ tenantId: new ObjectId(tenantId), status: 'pending' })
  return doc ? toRequest(doc) : null
}

export async function getCarRequest(id: string): Promise<CarRequest | null> {
  if (!ObjectId.isValid(id)) return null
  const col = await requestsCollection()
  const doc = await col.findOne({ _id: new ObjectId(id) })
  return doc ? toRequest(doc) : null
}

export async function listPendingCarRequests(): Promise<CarRequest[]> {
  const col = await requestsCollection()
  const docs = await col.find({ status: 'pending' }).sort({ createdAt: 1 }).limit(500).toArray()
  return docs.map(toRequest)
}

export async function countPendingCarRequests(): Promise<number> {
  const col = await requestsCollection()
  return col.countDocuments({ status: 'pending' })
}

/**
 * Close a PENDING request (atomic: only pending → final). `tenantId` scopes the
 * update so a tenant can only withdraw their own request.
 */
export async function closeCarRequest(
  id: string,
  status: Exclude<CarRequestStatus, 'pending'>,
  tenantId?: string,
): Promise<boolean> {
  if (!ObjectId.isValid(id) || (tenantId !== undefined && !ObjectId.isValid(tenantId))) return false
  const col = await requestsCollection()
  const filter: Partial<CarRequestDoc> = { _id: new ObjectId(id), status: 'pending' }
  if (tenantId) filter.tenantId = new ObjectId(tenantId)
  const res = await col.updateOne(filter, { $set: { status, decidedAt: new Date() } })
  return res.modifiedCount === 1
}

/** On assignment: close the tenant's pending request, if any (fulfilled if it was for this car, else declined). */
export async function settleRequestOnAssign(tenantId: string, carId: string | undefined): Promise<void> {
  const pending = await getPendingCarRequest(tenantId)
  if (!pending) return
  await closeCarRequest(pending.id, carId && pending.carId === carId ? 'fulfilled' : 'declined')
}
