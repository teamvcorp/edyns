import 'server-only'

import { Binary, ObjectId, type Collection } from 'mongodb'
import { getDb } from './mongodb'
import { encryptBuffer, decryptBuffer } from './crypto'
import type { SniffedType } from './files'

/**
 * Car valuation REPORT files (the third-party PDF / screenshot behind a
 * valuation recorded with recordCarValuation in lib/cars.ts). ADMIN-ONLY.
 *
 * Same security model as leases and paystubs (lib/leases.ts):
 *  - never on public Blob storage — no URL exists for the file;
 *  - validated by magic bytes first (lib/files.ts checkUpload);
 *  - encrypted with AES-256-GCM (EE_ENCRYPTION_KEY) at rest in Mongo;
 *  - readable only through the admin-gated route
 *    app/admin/cars/[id]/valuations/[valuationId]/route.ts with no-store caching.
 *
 * Kept in its own collection (keyed by the valuation id) so the car document —
 * read on every catalog page — never carries file bytes.
 */

/** Stay under Vercel's ~4.5MB request-body cap. */
export const MAX_VALUATION_REPORT_BYTES = 4 * 1024 * 1024

interface ValuationReportDoc {
  /** = the valuation entry's id in cars.valuations. */
  _id: ObjectId
  carId: ObjectId
  /** iv | authTag | ciphertext (lib/crypto.ts encryptBuffer). */
  data: Binary
  contentType: SniffedType
  size: number
  uploadedAt: Date
}

let indexReady: Promise<unknown> | undefined

async function reportsCollection(): Promise<Collection<ValuationReportDoc>> {
  const db = await getDb()
  const col = db.collection<ValuationReportDoc>('carValuationReports')
  indexReady ??= col.createIndex({ carId: 1 }).catch((err) => {
    indexReady = undefined
    throw err
  })
  await indexReady
  return col
}

/** Encrypt + store a report. Bytes must ALREADY have passed checkUpload(). */
export async function saveValuationReport(
  carId: string,
  valuationId: string,
  file: { bytes: Buffer; contentType: SniffedType },
): Promise<void> {
  if (!ObjectId.isValid(carId) || !ObjectId.isValid(valuationId)) throw new Error('saveValuationReport: invalid id')
  const col = await reportsCollection()
  await col.insertOne({
    _id: new ObjectId(valuationId),
    carId: new ObjectId(carId),
    data: new Binary(encryptBuffer(file.bytes)),
    contentType: file.contentType,
    size: file.bytes.length,
    uploadedAt: new Date(),
  })
}

/** Decrypt a report for the admin viewer route. Scoped to the car, so ids can't be mixed. Null if none. */
export async function readValuationReport(
  carId: string,
  valuationId: string,
): Promise<{ bytes: Buffer; contentType: SniffedType } | null> {
  if (!ObjectId.isValid(carId) || !ObjectId.isValid(valuationId)) return null
  const col = await reportsCollection()
  const doc = await col.findOne({ _id: new ObjectId(valuationId), carId: new ObjectId(carId) })
  if (!doc) return null
  return { bytes: decryptBuffer(Buffer.from(doc.data.buffer)), contentType: doc.contentType }
}
