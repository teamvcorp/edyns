/**
 * TIER RULES — pure functions, all money in integer CENTS. Client-safe (no
 * `server-only`, no DB, no clock unless passed in) so the admin forms can show a
 * live PREVIEW; every WRITE re-runs the same functions on the server, which is
 * the only place a tier is decided. Unit-tested in lib/tier-rules.test.ts.
 *
 * Owner-approved rules (2026-12-16, docs/plans/tiers.md):
 *   1. Qualify: value / term ≤ QUALIFY_INCOME_PERCENT of verified monthly income
 *      (home term 360 mo → max 36× income; car term 120 mo → max 12× income).
 *   2. Payments never depend on value (40/30/10% — lib/programs.ts PROGRAMS).
 *   3. Homes: program value defaults to PROGRAM_VALUE_MARKUP × purchase cost.
 *      Cars: program value = latest third-party valuation.
 *   4. Homes: a family starts at the HIGHEST tier its income reaches.
 *   5. Cars: placed CAR_TIERS_BELOW_MAX tiers below the highest qualifying tier (floor 0).
 *
 * READING OF "QUALIFIES" (spec, noted here on purpose):
 *   - A family qualifies for a SPECIFIC home/car when that item's program value
 *     ≤ the family's max value (qualifiesForHome / qualifiesForCar).
 *   - Top tiers are OPEN-ENDED ("$250,001+" homes, "$30,001+" cars, owner
 *     2026-12-16): higher values still get the top tier; rule 1 caps each family.
 *   - CAR "highest qualifying tier" = the highest band whose TOP ≤ max car value
 *     (the open top band uses its reference top, $40,000, so placement is unchanged),
 *     i.e. every car in that band qualifies (carTierFor).
 *   - HOME "highest tier" = the band CONTAINING the max home value; when the max
 *     sits inside the band (`partial`), only homes up to the max qualify. E.g. a
 *     $15/hr family (max $81,900) reaches tier 2, but only tier-2 homes ≤ $81,900;
 *     otherwise their best fit is tier 1 (highestHomeTierFor → fullTier).
 *
 * Why integers: 0.1 × 360 in floating point is 36.00000000000001-ish; with cents
 * and whole-percent math every comparison below is exact.
 */

import {
  QUALIFY_INCOME_PERCENT,
  HOME_TERM_MONTHS,
  CAR_TERM_MONTHS,
  PROGRAM_VALUE_MARKUP,
  CAR_TIERS_BELOW_MAX,
  VALUATION_MAX_AGE_DAYS,
  isUpgradeReady,
} from './programs'
import { TIERS } from './tiers'
import { CAR_TIERS } from './car-tiers'
import { formatCurrency } from './format'

/** A tier band table (lib/tiers.ts, lib/car-tiers.ts). The last band may be open-ended ("+"). */
type Bands = readonly { value: number; maxCents: number; openEnded?: boolean }[]

/** Sanity cap for any dollar amount typed into a tier form ($10M) — a typo guard, not a policy. */
export const MAX_ENTERED_CENTS = 1_000_000_000

/** True for a non-negative whole number of cents within the sanity cap. */
export function isValidCents(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= MAX_ENTERED_CENTS
}

/**
 * Parse a dollar amount typed in a form ("81900", "81,900.50", "$81,900").
 * Blank → null. Negative, non-numeric, more than 2 decimals, or over the
 * sanity cap → 'invalid'. Returns whole cents.
 */
export function parseDollarsToCents(raw: string): number | null | 'invalid' {
  const s = raw.trim().replace(/[$,\s]/g, '')
  if (s === '') return null
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return 'invalid'
  const cents = Math.round(Number(s) * 100)
  return isValidCents(cents) ? cents : 'invalid'
}

/**
 * The band whose (previous top, top] range holds the value; anything above the
 * last top falls in the open-ended top band ("$250,001+" / "$30,001+").
 * No validity check — callers validate (lets huge incomes still find a band).
 */
function bandIndex(bands: Bands, cents: number): number {
  for (const b of bands) if (cents <= b.maxCents) return b.value
  return bands[bands.length - 1].value
}

/** Home tier (0–6) for a program value; null only if the value is invalid. Tier 6 is open-ended. */
export function homeTierForValue(valueCents: number): number | null {
  return isValidCents(valueCents) ? bandIndex(TIERS, valueCents) : null
}

/** Car tier (0–5) for a program value; null only if the value is invalid. Tier 5 is open-ended. */
export function carTierForValue(valueCents: number): number | null {
  return isValidCents(valueCents) ? bandIndex(CAR_TIERS, valueCents) : null
}

/**
 * ADMIN-ONLY help text for a band's dollar range: "$25,001–$50,000", or
 * "$250,001+" for the open-ended top band. Never render this on public pages.
 */
export function tierRangeText(kind: 'home' | 'car', tier: number): string {
  const bands: Bands = kind === 'home' ? TIERS : CAR_TIERS
  const band = bands[tier]
  if (!band) return ''
  const low = tier === 0 ? 0 : bands[tier - 1].maxCents / 100 + 1
  return band.openEnded ? `${formatCurrency(low)}+` : `${formatCurrency(low)}–${formatCurrency(band.maxCents / 100)}`
}

/** Rule 1: highest program value for `termMonths`, = income × percent × term / 100 (floored to the cent). */
function maxValueFor(incomeCents: number, termMonths: number): number {
  if (!isValidCents(incomeCents)) return 0
  return Math.floor((incomeCents * QUALIFY_INCOME_PERCENT * termMonths) / 100)
}

/** Highest home program value this verified monthly income qualifies for (36× income). */
export function maxHomeValue(incomeCents: number): number {
  return maxValueFor(incomeCents, HOME_TERM_MONTHS)
}

/** Highest car program value this verified monthly income qualifies for (12× income). */
export function maxCarValue(incomeCents: number): number {
  return maxValueFor(incomeCents, CAR_TERM_MONTHS)
}

/** Rule 1 for one specific home. */
export function qualifiesForHome(valueCents: number, incomeCents: number): boolean {
  return isValidCents(valueCents) && valueCents <= maxHomeValue(incomeCents)
}

/** Rule 1 for one specific car. */
export function qualifiesForCar(valueCents: number, incomeCents: number): boolean {
  return isValidCents(valueCents) && valueCents <= maxCarValue(incomeCents)
}

export type HomeTierReach = {
  /** Band containing the max home value (top tier when above it) — where placement starts (rule 4). */
  tier: number
  /** Highest band the family qualifies for in FULL (every home in it). Equals `tier` unless partial. */
  fullTier: number | null
  /** The family's max home program value (cents). */
  maxValueCents: number
  /**
   * True when only homes up to maxValueCents in `tier` qualify. Always true for
   * the open-ended top tier: it has no ceiling, so no income covers all of it.
   */
  partial: boolean
}

/** Rule 4: the highest home tier a verified monthly income reaches. */
export function highestHomeTierFor(incomeCents: number): HomeTierReach {
  const maxValueCents = maxHomeValue(incomeCents)
  const band = TIERS[bandIndex(TIERS, maxValueCents)]
  const tier = band.value
  const partial = 'openEnded' in band || maxValueCents < band.maxCents
  return { tier, fullTier: partial ? (tier > 0 ? tier - 1 : null) : tier, maxValueCents, partial }
}

export type CarTierPlacement = {
  /** Highest band whose TOP ≤ the max car value; null when even tier 0 isn't fully affordable. */
  highestTier: number | null
  /** Rule 5: CAR_TIERS_BELOW_MAX below highestTier, never below 0. */
  placementTier: number
  /** The family's max car program value (cents). */
  maxValueCents: number
}

/** Rule 5: where a family's car should come from. */
export function carTierFor(incomeCents: number): CarTierPlacement {
  const maxValueCents = maxCarValue(incomeCents)
  let highestTier: number | null = null
  for (const b of CAR_TIERS) if (b.maxCents <= maxValueCents) highestTier = b.value
  const placementTier = Math.max(0, (highestTier ?? 0) - CAR_TIERS_BELOW_MAX)
  return { highestTier, placementTier, maxValueCents }
}

/** Rule 3 (homes): suggested program value = purchase cost × PROGRAM_VALUE_MARKUP, rounded to the cent. */
export function defaultProgramValue(costCents: number): number | null {
  if (!isValidCents(costCents)) return null
  return Math.round(costCents * PROGRAM_VALUE_MARKUP)
}

/**
 * Verified monthly income in cents, or null when income isn't VERIFIED.
 * Tier decisions never use the income a tenant merely reported.
 */
export function verifiedIncomeCents(
  employment: { verified?: boolean; verifiedMonthlyIncome?: number | null } | undefined,
): number | null {
  const dollars = employment?.verified ? employment.verifiedMonthlyIncome : null
  if (typeof dollars !== 'number' || !Number.isFinite(dollars) || dollars <= 0) return null
  const cents = Math.round(dollars * 100)
  return isValidCents(cents) ? cents : null
}

/** Item 5: upgrade needs BOTH the reserve rule AND an income that reaches a higher home tier. */
export function isTierUpgradeReady(input: {
  reserveCents: number
  monthlyRentCents: number
  incomeCents: number | null
  currentTier: number | undefined | null
}): boolean {
  if (input.incomeCents === null) return false
  const reach = highestHomeTierFor(input.incomeCents).tier
  return isUpgradeReady(input.reserveCents, input.monthlyRentCents) && reach > (input.currentTier ?? 0)
}

/** Oldest valuation date still fresh enough to assign a car (VALUATION_MAX_AGE_DAYS before `now`). */
export function valuationCutoff(now: Date): Date {
  return new Date(now.getTime() - VALUATION_MAX_AGE_DAYS * 24 * 60 * 60 * 1000)
}

/** True when a valuation dated `valuedAt` may still be used to assign a car at `now`. */
export function isValuationFresh(valuedAt: Date | null | undefined, now: Date): boolean {
  if (!valuedAt) return false
  const t = new Date(valuedAt).getTime()
  return Number.isFinite(t) && t >= valuationCutoff(now).getTime() && t <= now.getTime()
}

export type CarPlacementCheck =
  { ok: true; overridden: boolean; placementTier: number } | { ok: false; message: string }

/**
 * Rules 1 + 5 for assigning one car. (Freshness is checked separately, inside the
 * atomic reserve step in lib/cars.ts, so a revaluation can't slip in between.)
 *
 * - No verified income → blocked (owner decision 2026-12-16).
 * - Value above the family's max → blocked; NO override can bypass rule 1.
 * - Tier above the "2 below" placement → allowed only with a family-size
 *   override reason (logged on the assignment).
 */
export function checkCarPlacement(input: {
  carValueCents: number | null | undefined
  incomeCents: number | null
  overrideReason?: string
}): CarPlacementCheck {
  if (input.incomeCents === null) return { ok: false, message: 'Verify this tenant’s income before assigning a car.' }
  const value = input.carValueCents
  if (value === null || value === undefined || !isValidCents(value)) {
    return { ok: false, message: 'This car has no valuation yet — record a third-party valuation first.' }
  }
  const carTier = carTierForValue(value)
  if (carTier === null) return { ok: false, message: 'This car’s valuation is invalid — record a new one.' }
  if (!qualifiesForCar(value, input.incomeCents)) {
    return {
      ok: false,
      message:
        'This car’s value is above what the tenant’s verified income qualifies for (rule 1). Pick a lower-value car.',
    }
  }
  const { placementTier } = carTierFor(input.incomeCents)
  if (carTier > placementTier) {
    if (!input.overrideReason?.trim()) {
      return {
        ok: false,
        message: `This tenant’s placement is car tier ${placementTier}; this car is tier ${carTier}. Give a family-size override reason to place them higher.`,
      }
    }
    return { ok: true, overridden: true, placementTier }
  }
  return { ok: true, overridden: false, placementTier }
}
