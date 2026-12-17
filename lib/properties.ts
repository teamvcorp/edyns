import 'server-only'

import { ObjectId, type Collection } from 'mongodb'
import { getDb } from './mongodb'
import type { Address } from './users'
import { homeTierForValue } from './tier-rules'

export type PropertyStatus = 'pending' | 'approved' | 'rejected'

export interface PropertyDoc {
  _id: ObjectId
  partnerId: ObjectId
  address: Address
  bedrooms: number
  bathrooms: number
  squareFeet: number
  lotSize: string
  coordinates?: { lat: number; lng: number }
  thumbnailUrl?: string
  galleryUrls: string[]
  assessedValue: number
  askingPrice: number
  /** Set by an admin at approval — what the partner will receive on cash-out. */
  equityGenerated?: number
  /**
   * Percent of each rent payment credited to the partner as equity. Admin-set per
   * property; applied by the Stripe webhook when rent is collected. Defaults to 10.
   */
  equitySharePercent?: number
  /**
   * Housing tier (0-6), DERIVED from programValueCents on every write
   * (homeTierForValue) — never posted by a form. Stored so the public listing can
   * filter/sort in Mongo. Records without programValueCents may still carry a
   * pre-2026-12-16 tier; readers ignore it (toProperty shows "Tier pending").
   */
  tier?: number
  /**
   * ADMIN-ONLY. Value used to QUALIFY a family (rule 1, lib/tier-rules.ts) and
   * set the tier. Defaults to 1.5 × purchase cost; admin may override. Never shown
   * publicly, never used for donor receipts, never changes what a tenant pays.
   */
  programValueCents?: number
  /** ADMIN-ONLY. What the home cost (or the basis for its program value). */
  purchaseCostCents?: number
  /** Minimum tenant monthly income (USD) required to move into this property. */
  incomeRequirement?: number
  /**
   * Monthly rent (USD, admin-set) for the affordable-homes list: a home is
   * recommended when rent ≤ 30% of a tenant's income (lib/programs.ts). Homes
   * without it are never recommended.
   */
  monthlyRent?: number
  status: PropertyStatus
  rejectionReason?: string
  /** True when an admin took this property in on a partner's behalf (audit trail). */
  createdByAdmin?: boolean
  /**
   * Previous owners, oldest first. Properties are bought and sold, so ownership
   * can be transferred; each entry records who held it and until when. Equity
   * already earned stays with the partner it was credited to (see lib/equity.ts) —
   * only FUTURE rent accrues to the new owner.
   */
  ownershipHistory?: { partnerId: ObjectId; until: Date }[]
  createdAt: Date
  updatedAt: Date
  approvedAt?: Date
}

/** Admin-only money fields — stripped from every Property that leaves this module (see toProperty). */
type ValueFields = 'programValueCents' | 'purchaseCostCents'

/**
 * Plain, serializable shape for passing to Client Components and public/partner
 * pages. It NEVER contains the program value or purchase cost; `tier` is the
 * derived tier (undefined = "Tier pending").
 */
export type Property = Omit<PropertyDoc, '_id' | 'partnerId' | 'ownershipHistory' | ValueFields> & {
  id: string
  partnerId: string
  ownershipHistory?: { partnerId: string; until: Date }[]
}

/** Admin pages only: a Property plus its admin-only value fields. */
export type AdminProperty = Property & Pick<PropertyDoc, ValueFields>

export interface PropertyInput {
  address: Address
  bedrooms: number
  bathrooms: number
  squareFeet: number
  lotSize: string
  coordinates?: { lat: number; lng: number }
  thumbnailUrl?: string
  galleryUrls: string[]
  assessedValue: number
  askingPrice: number
  incomeRequirement?: number
  monthlyRent?: number
  equitySharePercent?: number
  /** Admin-only (parsePropertyForm with admin: true). The tier is derived from it here, never passed in. */
  programValueCents?: number
  /** Admin-only. */
  purchaseCostCents?: number
}

/** Tier for a stored program value; undefined when the home isn't valued (or is over the top band). */
function derivedTier(programValueCents: number | undefined | null): number | undefined {
  return typeof programValueCents === 'number' ? (homeTierForValue(programValueCents) ?? undefined) : undefined
}

/**
 * Split an input into plain fields and the value fields, and DERIVE the tier on
 * the server. `$unset` lists value fields the admin cleared (so an edit can
 * remove a value instead of storing null).
 */
function splitValueFields<T extends PropertyInput>(input: T) {
  const { programValueCents, purchaseCostCents, ...plain } = input
  const set: Partial<PropertyDoc> = {}
  const unset: Record<string, ''> = {}
  if (typeof programValueCents === 'number') {
    set.programValueCents = programValueCents
    const tier = derivedTier(programValueCents)
    if (tier !== undefined) set.tier = tier
    else unset.tier = ''
  } else {
    unset.programValueCents = ''
    unset.tier = ''
  }
  if (typeof purchaseCostCents === 'number') set.purchaseCostCents = purchaseCostCents
  else unset.purchaseCostCents = ''
  return { plain, set, unset }
}

async function propertiesCollection(): Promise<Collection<PropertyDoc>> {
  const db = await getDb()
  const col = db.collection<PropertyDoc>('properties')
  await col.createIndex({ partnerId: 1, createdAt: -1 })
  await col.createIndex({ status: 1 })
  return col
}

/**
 * Public/partner-safe mapper. SECURITY: drops the admin-only value fields, and
 * replaces any stored tier with the one derived from the program value — an
 * unvalued (pre-migration) home reads as tier undefined = "Tier pending".
 */
function toProperty(doc: PropertyDoc): Property {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- purchaseCostCents is dropped on purpose
  const { _id, partnerId, ownershipHistory, programValueCents, purchaseCostCents, tier: _storedTier, ...rest } = doc
  return {
    ...rest,
    tier: derivedTier(programValueCents),
    id: _id.toString(),
    partnerId: partnerId.toString(),
    // ObjectIds aren't serializable to Client Components — expose plain strings.
    ownershipHistory: ownershipHistory?.map((h) => ({ partnerId: h.partnerId.toString(), until: h.until })),
  }
}

/** Admin-only mapper: the safe Property plus the value fields. Only admin pages may call admin getters. */
function toAdminProperty(doc: PropertyDoc): AdminProperty {
  return {
    ...toProperty(doc),
    programValueCents: doc.programValueCents ?? undefined,
    purchaseCostCents: doc.purchaseCostCents ?? undefined,
  }
}

/** Partner submission. Value fields are admin-only, so they are never taken from this path. */
export async function createProperty(partnerId: string, input: PropertyInput): Promise<Property> {
  const col = await propertiesCollection()
  const now = new Date()
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- partners can't set value fields
  const { programValueCents, purchaseCostCents, ...plain } = input
  const doc: PropertyDoc = {
    _id: new ObjectId(),
    partnerId: new ObjectId(partnerId),
    ...plain,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  }
  await col.insertOne(doc)
  return toProperty(doc)
}

/**
 * Admin intake: create a property on a partner's behalf in a single write, with
 * the admin-controlled fields (status, tier, equity…) set up front. An approved
 * property gets its approval timestamp, matching approveProperty/updateProperty.
 */
export async function createPropertyAsAdmin(
  partnerId: string,
  input: PropertyInput & { status: PropertyStatus; equityGenerated?: number },
): Promise<Property> {
  const col = await propertiesCollection()
  const now = new Date()
  const { plain, set } = splitValueFields(input) // tier derived here, on the server
  const doc: PropertyDoc = {
    _id: new ObjectId(),
    partnerId: new ObjectId(partnerId),
    ...plain,
    ...set,
    createdByAdmin: true,
    createdAt: now,
    updatedAt: now,
    ...(input.status === 'approved' ? { approvedAt: now } : {}),
  }
  await col.insertOne(doc)
  return toProperty(doc)
}

/**
 * Transfer ownership (property bought/sold). Atomic: the previous owner is
 * pushed onto ownershipHistory in the same update that sets the new owner, and
 * the filter on the current owner stops a stale form from clobbering a transfer
 * made in the meantime. Returns false if nothing matched.
 */
export async function transferProperty(id: string, fromPartnerId: string, toPartnerId: string): Promise<boolean> {
  if (!ObjectId.isValid(id) || !ObjectId.isValid(fromPartnerId) || !ObjectId.isValid(toPartnerId)) return false
  const col = await propertiesCollection()
  const res = await col.updateOne(
    { _id: new ObjectId(id), partnerId: new ObjectId(fromPartnerId) },
    {
      $set: { partnerId: new ObjectId(toPartnerId), updatedAt: new Date() },
      $push: { ownershipHistory: { partnerId: new ObjectId(fromPartnerId), until: new Date() } },
    },
  )
  return res.matchedCount === 1
}

export async function listPropertiesByPartner(partnerId: string): Promise<Property[]> {
  if (!ObjectId.isValid(partnerId)) return []
  const col = await propertiesCollection()
  const docs = await col.find({ partnerId: new ObjectId(partnerId) }).sort({ createdAt: -1 }).toArray()
  return docs.map(toProperty)
}

/**
 * Delete a property only if it belongs to the partner AND is still pending.
 * Approved/rejected properties are locked because equity is involved.
 * Returns true if a document was deleted.
 */
export async function deletePendingProperty(id: string, partnerId: string): Promise<boolean> {
  if (!ObjectId.isValid(id) || !ObjectId.isValid(partnerId)) return false
  const col = await propertiesCollection()
  const res = await col.deleteOne({
    _id: new ObjectId(id),
    partnerId: new ObjectId(partnerId),
    status: 'pending',
  })
  return res.deletedCount === 1
}

export async function getPropertyById(id: string): Promise<Property | null> {
  if (!ObjectId.isValid(id)) return null
  const col = await propertiesCollection()
  const doc = await col.findOne({ _id: new ObjectId(id) })
  return doc ? toProperty(doc) : null
}

// ---- Admin ----

/** ADMIN PAGES ONLY — includes program value + purchase cost. */
export async function getAdminPropertyById(id: string): Promise<AdminProperty | null> {
  if (!ObjectId.isValid(id)) return null
  const col = await propertiesCollection()
  const doc = await col.findOne({ _id: new ObjectId(id) })
  return doc ? toAdminProperty(doc) : null
}

/** ADMIN PAGES ONLY — includes program value + purchase cost. */
export async function listAllProperties(status?: PropertyStatus): Promise<AdminProperty[]> {
  const col = await propertiesCollection()
  const filter = status ? { status } : {}
  const docs = await col.find(filter).sort({ createdAt: -1 }).toArray()
  return docs.map(toAdminProperty)
}

/**
 * Public listing — only approved properties, ordered by tier then newest.
 * The tier filter only matches VALUED homes: an unvalued home ("Tier pending")
 * still lists under "All tiers" but never under a specific tier (owner decision
 * 2026-12-16), even if it carries a pre-migration tier number.
 */
export async function listApprovedProperties(filter?: { zip?: string; tier?: number }): Promise<Property[]> {
  const col = await propertiesCollection()
  const query: Record<string, unknown> = { status: 'approved' }
  if (filter?.zip) query['address.postalCode'] = filter.zip
  if (filter?.tier !== undefined && Number.isFinite(filter.tier)) {
    query.tier = filter.tier
    query.programValueCents = { $type: 'number' }
  }
  const docs = await col.find(query).sort({ tier: 1, createdAt: -1 }).toArray()
  return docs.map(toProperty)
}

/** Approve a property. The tier is DERIVED from programValueCents here — callers can't pass one. */
export async function approveProperty(
  id: string,
  opts: {
    equityGenerated: number
    programValueCents: number
    purchaseCostCents?: number
    incomeRequirement: number
    equitySharePercent: number
  },
): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false
  const tier = derivedTier(opts.programValueCents)
  if (tier === undefined) return false // over the top band — the action refuses this first
  const col = await propertiesCollection()
  const res = await col.updateOne(
    { _id: new ObjectId(id) },
    {
      $set: {
        status: 'approved',
        equityGenerated: opts.equityGenerated,
        programValueCents: opts.programValueCents,
        tier,
        ...(opts.purchaseCostCents !== undefined ? { purchaseCostCents: opts.purchaseCostCents } : {}),
        incomeRequirement: opts.incomeRequirement,
        equitySharePercent: opts.equitySharePercent,
        approvedAt: new Date(),
        updatedAt: new Date(),
      },
      $unset: { rejectionReason: '' },
    },
  )
  return res.matchedCount === 1
}

export async function rejectProperty(id: string, reason: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false
  const col = await propertiesCollection()
  const res = await col.updateOne(
    { _id: new ObjectId(id) },
    { $set: { status: 'rejected', rejectionReason: reason, updatedAt: new Date() } },
  )
  return res.matchedCount === 1
}

/** Admin edit of any property field (including status & equity). */
export async function updateProperty(
  id: string,
  input: PropertyInput & { status: PropertyStatus; equityGenerated?: number; equitySharePercent?: number },
): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false
  const col = await propertiesCollection()
  // Tier derived from the program value on the server; cleared values are $unset.
  const { plain, set: valueSet, unset } = splitValueFields(input)
  const set: Partial<PropertyDoc> = { ...plain, ...valueSet, updatedAt: new Date() }
  if (input.status === 'approved' && !('approvedAt' in set)) set.approvedAt = new Date()
  const update: Record<string, unknown> = { $set: set }
  if (Object.keys(unset).length) update.$unset = unset
  const res = await col.updateOne({ _id: new ObjectId(id) }, update)
  return res.matchedCount === 1
}

/** Admin override delete — works regardless of status. */
export async function adminDeleteProperty(id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false
  const col = await propertiesCollection()
  const res = await col.deleteOne({ _id: new ObjectId(id) })
  return res.deletedCount === 1
}

/** Total equity generated (USD) across a partner's approved properties. */
export async function totalEquityByPartner(partnerId: string): Promise<number> {
  if (!ObjectId.isValid(partnerId)) return 0
  const col = await propertiesCollection()
  const rows = await col
    .aggregate<{ total: number }>([
      { $match: { partnerId: new ObjectId(partnerId), status: 'approved' } },
      { $group: { _id: null, total: { $sum: '$equityGenerated' } } },
    ])
    .toArray()
  return rows[0]?.total ?? 0
}

/** Map of partnerId -> property count (admin list). */
export async function propertyCountsByPartner(): Promise<Record<string, number>> {
  const col = await propertiesCollection()
  const rows = await col.aggregate<{ _id: ObjectId; count: number }>([
    { $group: { _id: '$partnerId', count: { $sum: 1 } } },
  ]).toArray()
  const out: Record<string, number> = {}
  for (const r of rows) out[r._id.toString()] = r.count
  return out
}
