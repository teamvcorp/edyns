/**
 * HOME tiers (owner-approved 2026-12-16, docs/plans/tiers.md). Client-safe.
 *
 * A home's tier comes ONLY from its program value (lib/tier-rules.ts
 * homeTierForValue) — it is derived on the server whenever the value is saved,
 * never picked by hand and never trusted from the browser.
 *
 * Bands are in CENTS, upper bound INCLUSIVE: a home worth exactly $25,000 is
 * tier 0; $25,000.01 and up is tier 1.
 *
 * TOP TIER IS OPEN-ENDED ("$250,001+", owner 2026-12-16): some families'
 * incomes reach past the old $300,000 top, so a higher-value home still lands
 * in tier 6 — rule 1 (value ≤ 36× verified income) is what limits each family.
 * The top band keeps `maxCents` as a REFERENCE top, used only to decide when a
 * family qualifies for the whole band (lib/tier-rules.ts highestHomeTierFor).
 *
 * PUBLIC PAGES show the number + label only ("Tier 2 · Larger apartment /
 * townhome") — never the dollar bands or a home's program value.
 */
export const TIERS = [
  { value: 0, label: 'Starter: studio apartment', maxCents: 2_500_000 },
  { value: 1, label: 'Apartment / condo', maxCents: 5_000_000 },
  { value: 2, label: 'Larger apartment / townhome', maxCents: 10_000_000 },
  { value: 3, label: 'Duplex / small house', maxCents: 15_000_000 },
  { value: 4, label: 'Stand-alone house', maxCents: 20_000_000 },
  { value: 5, label: 'Medium house', maxCents: 25_000_000 },
  { value: 6, label: 'Large house', maxCents: 30_000_000, openEnded: true },
] as const

export const MIN_TIER = 0
export const MAX_TIER = 6

/** Shown for a home that has no program value yet (e.g. before migration). */
export const TIER_PENDING = 'Tier pending'

/** The tier's name, e.g. "Duplex / small house". Unknown/missing → "Tier pending". */
export function tierLabel(tier: number | undefined | null): string {
  if (tier === undefined || tier === null) return TIER_PENDING
  return TIERS.find((t) => t.value === tier)?.label ?? `Tier ${tier}`
}

/**
 * Full display text — use this everywhere a home's tier is shown:
 * "Tier 3 · Duplex / small house", or "Tier pending" when the home isn't valued.
 */
export function tierText(tier: number | undefined | null): string {
  if (tier === undefined || tier === null) return TIER_PENDING
  return `Tier ${tier} · ${tierLabel(tier)}`
}
