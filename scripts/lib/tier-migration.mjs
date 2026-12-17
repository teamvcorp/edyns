// Pure planning logic for scripts/migrate-tiers.mjs (no DB, no I/O) so it can be
// unit-tested. The band tops below MUST equal lib/tiers.ts and lib/car-tiers.ts —
// scripts/lib/tier-migration.test.mjs fails the test run if they ever drift.
// (Plain .mjs because a one-off Node script can't import the app's TypeScript.)
//
// The TOP band of each table is OPEN-ENDED ("$250,001+" / "$30,001+", owner
// 2026-12-16): a value above the last top still gets the top tier.

/** Home tier band tops in cents (inclusive), tier 0..6 — mirrors lib/tiers.ts TIERS[].maxCents. */
export const HOME_BAND_TOPS_CENTS = [2_500_000, 5_000_000, 10_000_000, 15_000_000, 20_000_000, 25_000_000, 30_000_000]
/** Car tier band tops in cents (inclusive), tier 0..5 — mirrors lib/car-tiers.ts CAR_TIERS[].maxCents. */
export const CAR_BAND_TOPS_CENTS = [750_000, 1_200_000, 1_800_000, 2_400_000, 3_000_000, 4_000_000]

/** Same $10M typo guard as lib/tier-rules.ts MAX_ENTERED_CENTS. */
export const MAX_ENTERED_CENTS = 1_000_000_000

/** Tier for a value: first band whose top ≥ value, else the open-ended top band. Null only when invalid. */
export function tierFor(tops, cents) {
  if (typeof cents !== 'number' || !Number.isSafeInteger(cents) || cents < 0 || cents > MAX_ENTERED_CENTS) return null
  const i = tops.findIndex((top) => cents <= top)
  return i === -1 ? tops.length - 1 : i
}

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)

/**
 * What to do with one record. Only the stored `tier` is ever changed, and only
 * when a program value exists. Records without a value are left untouched
 * ("needs value") — the app shows them as "Tier pending" until an admin values them.
 *   action: 'set'          → write tier = newTier
 *           'ok'           → stored tier already matches
 *           'needs value'  → no program value; unchanged
 *           'invalid value'→ stored value isn't a sane whole-cents amount; unchanged, admin must fix
 */
export function planRecord(doc, tops) {
  const oldTier = isNum(doc.tier) ? doc.tier : null
  const valueCents = isNum(doc.programValueCents) ? doc.programValueCents : null
  if (valueCents === null) return { oldTier, valueCents, newTier: null, action: 'needs value' }
  const newTier = tierFor(tops, valueCents)
  if (newTier === null) return { oldTier, valueCents, newTier: null, action: 'invalid value' }
  return { oldTier, valueCents, newTier, action: newTier === oldTier ? 'ok' : 'set' }
}

const money = (cents) =>
  cents === null ? '—' : `$${(cents / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
const tierText = (t) => (t === null ? '—' : String(t))

/** One aligned line of dry-run / apply output. */
export function formatPlanLine(label, status, plan) {
  const what = {
    set: `→ new tier ${plan.newTier}`,
    ok: `→ tier ${plan.newTier} (already correct)`,
    'needs value': '→ NEEDS VALUE (left unchanged; the app shows it as tier pending)',
    'invalid value': '→ INVALID STORED VALUE (left unchanged; admin must fix)',
  }[plan.action]
  return `  ${label.padEnd(44).slice(0, 44)} ${status.padEnd(9)} old tier ${tierText(plan.oldTier).padEnd(2)} value ${money(plan.valueCents).padEnd(12)} ${what}`
}

/** Counts per action, for the summary line. */
export function summarize(plans) {
  const out = { set: 0, ok: 0, 'needs value': 0, 'invalid value': 0 }
  for (const p of plans) out[p.action] += 1
  return out
}
