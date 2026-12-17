// Guards the migration script: its band copies must match the app's, and its plan
// must only ever change records that have a program value. Run: npm test
import { describe, expect, it } from 'vitest'
import { HOME_BAND_TOPS_CENTS, CAR_BAND_TOPS_CENTS, planRecord, tierFor, summarize } from './tier-migration.mjs'
import { TIERS } from '../../lib/tiers'
import { CAR_TIERS } from '../../lib/car-tiers'
import { homeTierForValue, carTierForValue } from '../../lib/tier-rules'

describe('migration band copies match the app', () => {
  it('home tops = lib/tiers.ts', () => expect(HOME_BAND_TOPS_CENTS).toEqual(TIERS.map((t) => t.maxCents)))
  it('car tops = lib/car-tiers.ts', () => expect(CAR_BAND_TOPS_CENTS).toEqual(CAR_TIERS.map((t) => t.maxCents)))
  it('same tier as the app at every edge', () => {
    for (const v of [0, 2_500_000, 2_500_001, 10_000_000, 30_000_000, 30_000_001, 90_000_000, -1, 1_000_000_001]) {
      expect(tierFor(HOME_BAND_TOPS_CENTS, v)).toBe(homeTierForValue(v))
    }
    for (const v of [0, 750_000, 750_001, 4_000_000, 4_000_001, 9_000_000, -1]) {
      expect(tierFor(CAR_BAND_TOPS_CENTS, v)).toBe(carTierForValue(v))
    }
  })
})

describe('planRecord', () => {
  it('leaves records without a value unchanged', () => {
    expect(planRecord({ tier: 3 }, HOME_BAND_TOPS_CENTS)).toEqual({
      oldTier: 3,
      valueCents: null,
      newTier: null,
      action: 'needs value',
    })
  })
  it('re-tiers a valued record from the old 0–5 scale', () => {
    // $81,900 was "tier 2" before too, but e.g. $40,000 moves from old tier 0 → new tier 1.
    expect(planRecord({ tier: 0, programValueCents: 4_000_000 }, HOME_BAND_TOPS_CENTS).action).toBe('set')
    expect(planRecord({ tier: 1, programValueCents: 4_000_000 }, HOME_BAND_TOPS_CENTS).action).toBe('ok')
  })
  it('puts a value above the old top in the open-ended top tier', () => {
    expect(planRecord({ programValueCents: 4_500_000 }, CAR_BAND_TOPS_CENTS)).toMatchObject({
      action: 'set',
      newTier: 5,
    })
    expect(planRecord({ programValueCents: 45_000_000 }, HOME_BAND_TOPS_CENTS)).toMatchObject({
      action: 'set',
      newTier: 6,
    })
  })
  it('flags an invalid stored value without changing it', () => {
    expect(planRecord({ programValueCents: -5 }, CAR_BAND_TOPS_CENTS).action).toBe('invalid value')
    expect(planRecord({ programValueCents: 1.5 }, HOME_BAND_TOPS_CENTS).action).toBe('invalid value')
  })
  it('summarizes', () => {
    const plans = [{ action: 'set' }, { action: 'needs value' }, { action: 'needs value' }]
    expect(summarize(plans)).toEqual({ set: 1, ok: 0, 'needs value': 2, 'invalid value': 0 })
  })
})
