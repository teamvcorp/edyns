// Unit tests for the owner-approved tier rules (docs/plans/tiers.md).
// Run: npm test   (Vitest — pure functions only, no DB, no network).
import { describe, expect, it } from 'vitest'
import {
  homeTierForValue,
  carTierForValue,
  maxHomeValue,
  maxCarValue,
  highestHomeTierFor,
  carTierFor,
  defaultProgramValue,
  qualifiesForHome,
  qualifiesForCar,
  parseDollarsToCents,
  verifiedIncomeCents,
  isTierUpgradeReady,
  isValuationFresh,
  checkCarPlacement,
  tierRangeText,
} from './tier-rules'
import { tierText, TIERS, MAX_TIER } from './tiers'
import { CAR_TIERS, MAX_CAR_TIER } from './car-tiers'

const $ = (dollars: number) => Math.round(dollars * 100) // dollars → cents
/** Spec: monthly = hourly × 35 hrs × 52 weeks / 12, in cents. */
const monthlyCentsFromHourly = (hourly: number) => Math.round(((hourly * 35 * 52) / 12) * 100)

describe('band tables', () => {
  it('home tiers run 0–6 and car tiers 0–5', () => {
    expect(TIERS.map((t) => t.value)).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(MAX_TIER).toBe(6)
    expect(CAR_TIERS.map((t) => t.value)).toEqual([0, 1, 2, 3, 4, 5])
    expect(MAX_CAR_TIER).toBe(5)
  })
})

describe('homeTierForValue — band edges (upper bound inclusive)', () => {
  it('$0 and $25,000 are tier 0; $25,001 is tier 1', () => {
    expect(homeTierForValue(0)).toBe(0)
    expect(homeTierForValue($(25_000))).toBe(0)
    expect(homeTierForValue($(25_001))).toBe(1)
    expect(homeTierForValue($(25_000) + 1)).toBe(1) // one cent over the edge
  })
  it('maps every band top to its own tier', () => {
    expect(homeTierForValue($(50_000))).toBe(1)
    expect(homeTierForValue($(100_000))).toBe(2)
    expect(homeTierForValue($(150_000))).toBe(3)
    expect(homeTierForValue($(200_000))).toBe(4)
    expect(homeTierForValue($(250_000))).toBe(5)
    expect(homeTierForValue($(300_000))).toBe(6)
  })
  it('top tier is open-ended: above $300,000 is still tier 6 ("$250,001+")', () => {
    expect(homeTierForValue($(300_000) + 1)).toBe(6)
    expect(homeTierForValue($(900_000))).toBe(6)
  })
  it('rejects invalid input', () => {
    expect(homeTierForValue(-1)).toBeNull()
    expect(homeTierForValue(1.5)).toBeNull()
    expect(homeTierForValue(Number.NaN)).toBeNull()
  })
})

describe('carTierForValue — band edges', () => {
  it('$7,500 is tier 0; $7,501 is tier 1', () => {
    expect(carTierForValue($(7_500))).toBe(0)
    expect(carTierForValue($(7_501))).toBe(1)
  })
  it('band tops', () => {
    expect(carTierForValue($(12_000))).toBe(1)
    expect(carTierForValue($(18_000))).toBe(2)
    expect(carTierForValue($(24_000))).toBe(3)
    expect(carTierForValue($(30_000))).toBe(4)
    expect(carTierForValue($(40_000))).toBe(5)
  })
  it('top tier is open-ended: above $40,000 is still car tier 5 ("$30,001+")', () => {
    expect(carTierForValue($(40_000) + 1)).toBe(5)
    expect(carTierForValue($(65_000))).toBe(5)
  })
  it('range text (admin-only) shows "+" on the top tiers', () => {
    expect(tierRangeText('home', 0)).toBe('$0–$25,000')
    expect(tierRangeText('home', 1)).toBe('$25,001–$50,000')
    expect(tierRangeText('home', 6)).toBe('$250,001+')
    expect(tierRangeText('car', 5)).toBe('$30,001+')
  })
})

describe('max values (rule 1)', () => {
  it('home = 36× and car = 12× monthly income', () => {
    expect(maxHomeValue($(1_000))).toBe($(36_000))
    expect(maxCarValue($(1_000))).toBe($(12_000))
  })
  it('qualifying is value ≤ max (inclusive)', () => {
    expect(qualifiesForHome($(36_000), $(1_000))).toBe(true)
    expect(qualifiesForHome($(36_000) + 1, $(1_000))).toBe(false)
    expect(qualifiesForCar($(12_000), $(1_000))).toBe(true)
    expect(qualifiesForCar($(12_000) + 1, $(1_000))).toBe(false)
  })
})

describe('worked example: $15/hr family (35 hrs/week)', () => {
  const income = monthlyCentsFromHourly(15)
  it('earns $2,275/mo', () => expect(income).toBe($(2_275)))
  it('max home $81,900 → reaches tier 2 only for homes ≤ $81,900, else tier 1', () => {
    expect(maxHomeValue(income)).toBe($(81_900))
    expect(highestHomeTierFor(income)).toEqual({ tier: 2, fullTier: 1, maxValueCents: $(81_900), partial: true })
    expect(qualifiesForHome($(81_900), income)).toBe(true)
    expect(qualifiesForHome($(90_000), income)).toBe(false)
  })
  it('max car $27,300 → highest qualifying tier 3 → placed in car tier 1', () => {
    expect(maxCarValue(income)).toBe($(27_300))
    expect(carTierFor(income)).toEqual({ highestTier: 3, placementTier: 1, maxValueCents: $(27_300) })
  })
})

describe('worked example: $50/hr family (35 hrs/week)', () => {
  const income = monthlyCentsFromHourly(50)
  it('earns ≈ $7,583/mo', () => expect(Math.round(income / 100)).toBe(7_583))
  it('max home ≈ $273,000 → a tier-6 home qualifies if its value ≤ the max', () => {
    expect(Math.round(maxHomeValue(income) / 100)).toBe(273_000)
    expect(highestHomeTierFor(income).tier).toBe(6)
    expect(qualifiesForHome($(270_000), income)).toBe(true)
    expect(qualifiesForHome($(290_000), income)).toBe(false)
  })
  it('max car ≈ $91,000 → highest tier 5 → placed in car tier 3', () => {
    expect(Math.round(maxCarValue(income) / 100)).toBe(91_000)
    const p = carTierFor(income)
    expect(p.highestTier).toBe(5)
    expect(p.placementTier).toBe(3)
  })
})

describe('incomes above the old top bands', () => {
  const income = monthlyCentsFromHourly(80) // ≈ $12,133/mo → max home ≈ $436,800, max car ≈ $145,600
  it('reaches tier 6; a $400k home qualifies, a $450k one does not (rule 1 still caps)', () => {
    const reach = highestHomeTierFor(income)
    expect(reach.tier).toBe(6)
    expect(reach.partial).toBe(true) // open-ended: no income covers ALL of tier 6
    expect(reach.fullTier).toBe(5)
    expect(qualifiesForHome($(400_000), income)).toBe(true)
    expect(qualifiesForHome($(450_000), income)).toBe(false)
  })
  it('car placement is unchanged: highest 5 → placed in 3; a $60k car needs an override, never bypasses rule 1', () => {
    expect(carTierFor(income)).toMatchObject({ highestTier: 5, placementTier: 3 })
    expect(checkCarPlacement({ carValueCents: $(60_000), incomeCents: income }).ok).toBe(false)
    expect(
      checkCarPlacement({ carValueCents: $(60_000), incomeCents: income, overrideReason: 'Large family' }).ok,
    ).toBe(true)
  })
  it('a max home value above the $10M typo guard still lands in the top tier, not tier 0', () => {
    expect(highestHomeTierFor($(500_000)).tier).toBe(6)
  })
})

describe('carTierFor — the "2 below" rule and its floor', () => {
  it('never goes below tier 0', () => {
    expect(carTierFor($(700)).placementTier).toBe(0) // max car $8,400 → highest 0 → floor 0
    expect(carTierFor($(1_000)).placementTier).toBe(0) // max $12,000 → highest 1 → floor 0
    expect(carTierFor($(1_500)).placementTier).toBe(0) // max $18,000 → highest 2 → 0
  })
  it('with no fully-affordable tier the highest is null and placement is 0', () => {
    expect(carTierFor($(500))).toEqual({ highestTier: null, placementTier: 0, maxValueCents: $(6_000) })
  })
  it('exact band top counts as qualifying', () => {
    expect(carTierFor($(2_000)).highestTier).toBe(3) // max $24,000 = tier-3 top
  })
})

describe('defaultProgramValue (rule 3, homes)', () => {
  it('is 1.5 × cost, rounded to the cent', () => {
    expect(defaultProgramValue($(100_000))).toBe($(150_000))
    expect(defaultProgramValue(1)).toBe(2) // 1.5¢ → 2¢
    expect(defaultProgramValue(-5)).toBeNull()
  })
})

describe('parseDollarsToCents', () => {
  it('parses plain and formatted dollars', () => {
    expect(parseDollarsToCents('81900')).toBe($(81_900))
    expect(parseDollarsToCents('$81,900.50')).toBe(8_190_050)
    expect(parseDollarsToCents('')).toBeNull()
  })
  it('rejects negatives, junk, 3 decimals and absurd amounts', () => {
    expect(parseDollarsToCents('-5')).toBe('invalid')
    expect(parseDollarsToCents('abc')).toBe('invalid')
    expect(parseDollarsToCents('1.234')).toBe('invalid')
    expect(parseDollarsToCents('99999999999')).toBe('invalid')
  })
})

describe('verifiedIncomeCents', () => {
  it('uses verified income only', () => {
    expect(verifiedIncomeCents({ verified: true, verifiedMonthlyIncome: 2275 })).toBe($(2_275))
    expect(verifiedIncomeCents({ verified: false, verifiedMonthlyIncome: 2275 })).toBeNull()
    expect(verifiedIncomeCents({ verified: true })).toBeNull()
    expect(verifiedIncomeCents(undefined)).toBeNull()
  })
})

describe('isTierUpgradeReady (reserve rule AND a higher tier)', () => {
  const income = monthlyCentsFromHourly(15) // reaches tier 2
  it('needs both conditions', () => {
    const base = { monthlyRentCents: $(800), incomeCents: income }
    expect(isTierUpgradeReady({ ...base, reserveCents: $(1_600), currentTier: 1 })).toBe(true)
    expect(isTierUpgradeReady({ ...base, reserveCents: $(1_599), currentTier: 1 })).toBe(false) // reserve short
    expect(isTierUpgradeReady({ ...base, reserveCents: $(5_000), currentTier: 2 })).toBe(false) // already at reach
    expect(isTierUpgradeReady({ ...base, reserveCents: $(5_000), incomeCents: null, currentTier: 0 })).toBe(false)
  })
})

describe('car valuation freshness (30 days)', () => {
  const now = new Date('2026-12-16T12:00:00Z')
  it('blocks with no valuation or one older than 30 days', () => {
    expect(isValuationFresh(undefined, now)).toBe(false)
    expect(isValuationFresh(new Date('2026-11-15T11:59:59Z'), now)).toBe(false)
  })
  it('allows a valuation within 30 days, not one dated in the future', () => {
    expect(isValuationFresh(new Date('2026-11-16T12:00:00Z'), now)).toBe(true)
    expect(isValuationFresh(new Date('2026-12-16T12:00:00Z'), now)).toBe(true)
    expect(isValuationFresh(new Date('2026-12-17T12:00:00Z'), now)).toBe(false)
  })
  it('revaluation changes the tier: $18,000 (tier 2) then $11,000 (tier 1)', () => {
    expect(carTierForValue($(18_000))).toBe(2)
    expect(carTierForValue($(11_000))).toBe(1)
  })
})

describe('checkCarPlacement (rules 1 + 5 at assignment)', () => {
  const income = monthlyCentsFromHourly(15) // max car $27,300, placement tier 1
  it('blocks without verified income', () => {
    expect(checkCarPlacement({ carValueCents: $(10_000), incomeCents: null }).ok).toBe(false)
  })
  it('blocks a car with no valuation', () => {
    expect(checkCarPlacement({ carValueCents: undefined, incomeCents: income }).ok).toBe(false)
  })
  it('allows a car at or below the placement tier', () => {
    expect(checkCarPlacement({ carValueCents: $(11_000), incomeCents: income })).toEqual({
      ok: true,
      overridden: false,
      placementTier: 1,
    })
  })
  it('needs an override reason above the placement tier', () => {
    expect(checkCarPlacement({ carValueCents: $(20_000), incomeCents: income }).ok).toBe(false)
    expect(checkCarPlacement({ carValueCents: $(20_000), incomeCents: income, overrideReason: '  ' }).ok).toBe(false)
    expect(
      checkCarPlacement({ carValueCents: $(20_000), incomeCents: income, overrideReason: 'Family of 7 needs 8 seats' }),
    ).toEqual({ ok: true, overridden: true, placementTier: 1 })
  })
  it('an override can never bypass rule 1', () => {
    expect(
      checkCarPlacement({ carValueCents: $(28_000), incomeCents: income, overrideReason: 'Large family' }).ok,
    ).toBe(false)
  })
})

describe('tierText (display)', () => {
  it('shows number + label, or Tier pending', () => {
    expect(tierText(3)).toBe('Tier 3 · Duplex / small house')
    expect(tierText(undefined)).toBe('Tier pending')
  })
})
