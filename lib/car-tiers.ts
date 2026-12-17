/**
 * CAR tiers (owner-approved 2026-12-16, docs/plans/tiers.md). Client-safe.
 *
 * A car's tier comes ONLY from its current program value — the latest
 * third-party valuation (lib/car-valuations.ts) — NEVER from its make, model or
 * body type. `typical` is help text for staff, not a rule.
 *
 * Bands are in CENTS, upper bound INCLUSIVE ($7,500.00 → tier 0; $7,500.01 →
 * tier 1).
 *
 * TOP TIER IS OPEN-ENDED ("$30,001+", owner 2026-12-16): a car valued above the
 * old $40,000 top is still tier 5 — rule 1 (value ≤ 12× verified income) limits
 * each family. `maxCents` on the top band is a REFERENCE top, used only to decide
 * when a family fully qualifies for that tier (lib/tier-rules.ts carTierFor), so
 * the "2 below" placement is unchanged.
 *
 * Public pages may show "Car tier N" only — never the dollar bands or a car's value.
 */
export const CAR_TIERS = [
  { value: 0, maxCents: 750_000, typical: 'Older compact, sedan or high-mileage minivan' },
  { value: 1, maxCents: 1_200_000, typical: 'Older minivan or SUV, economy sedan' },
  { value: 2, maxCents: 1_800_000, typical: 'Newer economy car, older family SUV' },
  { value: 3, maxCents: 2_400_000, typical: 'Midsize sedan, small SUV, newer minivan' },
  { value: 4, maxCents: 3_000_000, typical: 'Late-model family SUV or minivan' },
  { value: 5, maxCents: 4_000_000, typical: 'Near-new large SUV, minivan or truck', openEnded: true },
] as const

export const MIN_CAR_TIER = 0
export const MAX_CAR_TIER = 5

/** "Car tier 3", or "Car tier pending" for a car without a valuation yet. */
export function carTierLabel(tier: number | undefined | null): string {
  if (tier === undefined || tier === null) return 'Car tier pending'
  return `Car tier ${tier}`
}
