import 'server-only'

import type { PropertyInput, PropertyStatus } from './properties'
import { defaultProgramValue, homeTierForValue, parseDollarsToCents } from './tier-rules'
import { formatCents } from './format'
import { logWarn } from './log'

/**
 * Shared parsing + validation for property forms. Used by all three entry points
 * so the rules can never drift apart:
 *   - partner submits a property      (app/actions/properties.ts  → addProperty)
 *   - admin edits a property          (app/actions/admin.ts       → updatePropertyAction)
 *   - admin takes in a new property   (app/actions/admin-create.ts → createPropertyByAdmin)
 *
 * SECURITY: the partner path calls this WITHOUT `admin: true`, so status, tier,
 * equity and income-requirement fields are never even read from a partner's
 * form data — a partner cannot self-approve or set their own equity by posting
 * extra fields.
 */

const BASE_FIELDS = [
  'line1',
  'line2',
  'city',
  'state',
  'postalCode',
  'country',
  'bedrooms',
  'bathrooms',
  'squareFeet',
  'lotSize',
  'lat',
  'lng',
  'assessedValue',
  'askingPrice',
  'thumbnailUrl',
  'galleryUrls',
] as const

// No `tier` here on purpose: the tier is DERIVED from the program value on the
// server (lib/properties.ts) — a posted tier is never read.
const ADMIN_FIELDS = [
  'status',
  'equityGenerated',
  'purchaseCost',
  'programValue',
  'incomeRequirement',
  'equitySharePercent',
  'monthlyRent',
] as const

const STATUSES: PropertyStatus[] = ['pending', 'approved', 'rejected']

/** Images must be https files on our own Vercel Blob store (matches next.config.ts remotePatterns). */
const BLOB_HOST_SUFFIX = '.public.blob.vercel-storage.com'

export function isBlobImageUrl(u: unknown): u is string {
  if (typeof u !== 'string') return false
  try {
    const url = new URL(u)
    return url.protocol === 'https:' && url.hostname.endsWith(BLOB_HOST_SUFFIX)
  } catch {
    logWarn('upload-url', 'rejected malformed URL')
    return false
  }
}

/**
 * Parse a JSON array of image URLs posted by an ImageUploader form (hidden input),
 * keeping ONLY our own Blob-store URLs. Malformed JSON → empty list. Shared by the
 * property, car and car-offer forms so image validation can't drift.
 */
export function parseBlobUrlList(json: string, max = 20): string[] {
  if (!json) return []
  try {
    const parsed: unknown = JSON.parse(json)
    return Array.isArray(parsed) ? parsed.filter(isBlobImageUrl).slice(0, max) : []
  } catch {
    logWarn('upload-url', 'malformed image list JSON')
    return []
  }
}

function num(v: string): number | null {
  if (v.trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export type HomeValueResult =
  | { ok: true; programValueCents?: number; purchaseCostCents?: number }
  | { ok: false; field: 'purchaseCost' | 'programValue'; error: string }

/**
 * Admin-only home value fields (rule 3, docs/plans/tiers.md), posted in DOLLARS:
 *   purchaseCost  — what the home cost (optional)
 *   programValue  — override (optional); blank → PROGRAM_VALUE_MARKUP × purchase cost
 * Tier 6 is open-ended ("$250,001+"), so no value is refused for being high —
 * rule 1 limits each family at placement time. `requireValue` (approved
 * homes) demands one of the two, replacing the old "Choose a housing tier" rule.
 * Shared by parsePropertyForm and approvePropertyAction so the rule can't drift.
 */
export function parseHomeValueFields(
  purchaseCostRaw: string,
  programValueRaw: string,
  opts: { requireValue: boolean },
): HomeValueResult {
  const cost = parseDollarsToCents(purchaseCostRaw)
  if (cost === 'invalid') return { ok: false, field: 'purchaseCost', error: 'Enter the purchase cost in dollars.' }
  const override = parseDollarsToCents(programValueRaw)
  if (override === 'invalid') return { ok: false, field: 'programValue', error: 'Enter the program value in dollars.' }

  const programValueCents = override ?? (cost !== null ? defaultProgramValue(cost) : null)
  if (programValueCents === null) {
    return opts.requireValue
      ? { ok: false, field: 'programValue', error: 'Enter a purchase cost or program value — an approved home needs a tier.' }
      : { ok: true, purchaseCostCents: undefined, programValueCents: undefined }
  }
  // The top tier is open-ended ("$250,001+"), so any valid value gets a tier. Only
  // the $10M typo guard can fail here (e.g. 1.5 × a mistyped cost).
  if (homeTierForValue(programValueCents) === null) {
    return {
      ok: false,
      field: override === null ? 'purchaseCost' : 'programValue',
      error: `${formatCents(programValueCents)} looks too large — check the amount.`,
    }
  }
  return { ok: true, programValueCents, purchaseCostCents: cost ?? undefined }
}

export interface AdminPropertyFields {
  status: PropertyStatus
  equityGenerated?: number
  equitySharePercent?: number
}

export type PropertyParseResult =
  | { ok: false; errors: Record<string, string>; values: Record<string, string> }
  | { ok: true; values: Record<string, string>; input: PropertyInput; admin?: AdminPropertyFields }

export function parsePropertyForm(formData: FormData, opts: { admin?: boolean } = {}): PropertyParseResult {
  const get = (k: string) => String(formData.get(k) ?? '').trim()
  const fields: readonly string[] = opts.admin ? [...BASE_FIELDS, ...ADMIN_FIELDS] : BASE_FIELDS
  const values: Record<string, string> = {}
  for (const f of fields) values[f] = get(f)

  const errors: Record<string, string> = {}

  // Address
  if (!values.line1) errors.line1 = 'Enter the street address.'
  if (!values.city) errors.city = 'Enter the city.'
  if (!values.state) errors.state = 'Enter the state/region.'
  if (!values.postalCode) errors.postalCode = 'Enter the postal code.'
  if (!values.country) errors.country = 'Enter the country.'

  // Numbers
  const bedrooms = num(values.bedrooms)
  const bathrooms = num(values.bathrooms)
  const squareFeet = num(values.squareFeet)
  const assessedValue = num(values.assessedValue)
  const askingPrice = num(values.askingPrice)
  if (bedrooms === null || bedrooms < 0) errors.bedrooms = 'Enter the number of rooms.'
  if (bathrooms === null || bathrooms < 0) errors.bathrooms = 'Enter the number of bathrooms.'
  if (squareFeet === null || squareFeet <= 0) errors.squareFeet = 'Enter the square footage.'
  if (!values.lotSize) errors.lotSize = 'Enter the land/lot size.'
  if (assessedValue === null || assessedValue < 0) errors.assessedValue = 'Enter the current assessed value.'
  if (askingPrice === null || askingPrice < 0) errors.askingPrice = 'Enter the asking purchase price.'

  // Coordinates (both or neither)
  const lat = num(values.lat)
  const lng = num(values.lng)
  if ((values.lat && lat === null) || (values.lng && lng === null)) {
    errors.lat = 'Coordinates must be numbers.'
  }
  if ((values.lat && !values.lng) || (!values.lat && values.lng)) {
    errors.lat = 'Enter both latitude and longitude.'
  }

  // Images: only our own Blob store is accepted (drops anything else).
  const thumbnailUrl = isBlobImageUrl(values.thumbnailUrl) ? values.thumbnailUrl : undefined
  const galleryUrls = parseBlobUrlList(values.galleryUrls, 50)

  // Admin-only fields
  let admin: AdminPropertyFields | undefined
  let homeValue: HomeValueResult | null = null
  let incomeRequirement: number | null = null
  let monthlyRent: number | null = null
  if (opts.admin) {
    const status = values.status as PropertyStatus
    if (!STATUSES.includes(status)) errors.status = 'Choose a valid status.'

    const equityGenerated = num(values.equityGenerated)
    // Program value → tier (derived on save in lib/properties.ts). Required once approved.
    homeValue = parseHomeValueFields(values.purchaseCost, values.programValue, { requireValue: status === 'approved' })
    if (!homeValue.ok) errors[homeValue.field] = homeValue.error
    incomeRequirement = num(values.incomeRequirement)
    const equitySharePercent = num(values.equitySharePercent)
    monthlyRent = num(values.monthlyRent)
    if (values.monthlyRent && (monthlyRent === null || monthlyRent <= 0 || monthlyRent > 100_000)) {
      errors.monthlyRent = 'Enter the monthly rent in dollars (or leave it blank).'
    }
    if (equitySharePercent !== null && (equitySharePercent < 0 || equitySharePercent > 100)) {
      errors.equitySharePercent = 'Equity share must be between 0 and 100.'
    }
    // An approved property is public and earns equity, so it must be fully priced.
    if (status === 'approved') {
      if (equityGenerated === null || equityGenerated < 0) {
        errors.equityGenerated = 'Set the equity generated for an approved property.'
      }
      if (incomeRequirement === null || incomeRequirement < 0) {
        errors.incomeRequirement = 'Set the monthly income requirement.'
      }
    }
    admin = {
      status,
      equityGenerated: equityGenerated ?? undefined,
      equitySharePercent: equitySharePercent ?? undefined,
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors, values }

  const input: PropertyInput = {
    address: {
      line1: values.line1,
      line2: values.line2 || undefined,
      city: values.city,
      state: values.state,
      postalCode: values.postalCode,
      country: values.country,
    },
    bedrooms: bedrooms!,
    bathrooms: bathrooms!,
    squareFeet: squareFeet!,
    lotSize: values.lotSize,
    coordinates: lat !== null && lng !== null ? { lat, lng } : undefined,
    thumbnailUrl,
    galleryUrls,
    assessedValue: assessedValue!,
    askingPrice: askingPrice!,
  }
  if (opts.admin) {
    if (homeValue?.ok) {
      input.programValueCents = homeValue.programValueCents
      input.purchaseCostCents = homeValue.purchaseCostCents
    }
    input.incomeRequirement = incomeRequirement ?? undefined
    input.monthlyRent = monthlyRent ?? undefined
  }
  return { ok: true, values, input, admin }
}
