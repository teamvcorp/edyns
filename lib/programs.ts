// Tenant programs — the single source of truth for what each program collects.
//
// Client-safe (no `server-only`, no secrets): used by server actions, the admin
// billing form preview, the enrollment form's live affordability warning and
// the tenant dashboard copy. NEVER hard-code "40%" (or any rate) elsewhere —
// read it from here so a rate change is a one-line edit.
//
// Business rules (decided 2026-11-14, see README "Business rules"). Two building
// blocks — HOUSING and the CAR PROGRAM — offered alone or combined:
//   effort_exchange   40% of pay → rent for a home we manage (partner property).
//   own_landlord      30% of pay → rent we forward to the tenant's own landlord.
//   own_landlord_car  30% rent (as above) + 10% car program.
//   car_only          10% car program only.
// CAR PROGRAM: the 10% is KEPT by edynsgate (not savings, not refundable). After
// a trust period (CAR_TRUST_MONTHS of payments, admin can provide earlier/later)
// edynsgate provides a car and pays its insurance; the car is returned if the
// tenant stops paying or leaves (lib/car-assignments.ts). The car is owned by
// edynsgate, or by its nonprofit partner The Von Der Becke Academy Corp when it
// was donated (decided 2026-11-17) — never by the tenant.
// Every program requires the 35-hr/week effort commitment (REQUIRED_WEEKLY_HOURS).

import type { BillingFrequency } from './tenants' // type-only: erased at build, safe on the client

// Order = display order on the program chooser. Ids are stored on tenant records — never rename one.
export const PROGRAM_IDS = ['effort_exchange', 'own_landlord', 'own_landlord_car', 'car_only'] as const
export type ProgramId = (typeof PROGRAM_IDS)[number]

/** Records created before programs existed have no `program` field → Effort Exchange. */
export const DEFAULT_PROGRAM: ProgramId = 'effort_exchange'

export interface ProgramDef {
  id: ProgramId
  /** Full public name. */
  label: string
  /** Short eyebrow-style name. */
  short: string
  /** Share of monthly pay collected as rent (0 when the program has no rent). */
  rentRate: number
  /** Share of monthly pay collected for the car program (kept by edynsgate; 0 = no car). */
  carRate: number
  /** True when the tenant lives in a home we manage (partner equity, repairs, move-ins apply). */
  managedHousing: boolean
  /** True when we forward rent to a landlord we don't represent (needs lease + landlord details). */
  outsideLandlord: boolean
  /** One-sentence public description for the program chooser. */
  summary: string
}

export const PROGRAMS: Record<ProgramId, ProgramDef> = {
  effort_exchange: {
    id: 'effort_exchange',
    label: 'The Effort Exchange',
    short: 'Effort Exchange',
    rentRate: 0.4,
    carRate: 0,
    managedHousing: true,
    outsideLandlord: false,
    summary: 'Live in a home in our network. 40% of your pay covers your rent and utilities.',
  },
  own_landlord: {
    id: 'own_landlord',
    label: 'Your Home',
    short: 'Own landlord',
    rentRate: 0.3,
    carRate: 0,
    managedHousing: false,
    outsideLandlord: true,
    summary: 'Stay where you rent now. We collect 30% of your pay and pay your landlord for you.',
  },
  own_landlord_car: {
    id: 'own_landlord_car',
    label: 'Your Home + Car',
    short: 'Home + car',
    rentRate: 0.3,
    carRate: 0.1,
    managedHousing: false,
    outsideLandlord: true,
    summary:
      'Stay where you rent now — we pay your landlord from 30% of your pay. Add 10% and, after a few months, we provide a car and its insurance.',
  },
  car_only: {
    id: 'car_only',
    label: 'Car Program',
    short: 'Car program',
    rentRate: 0,
    carRate: 0.1,
    managedHousing: false,
    outsideLandlord: false,
    summary: 'Pay 10% of your pay. After a few months of payments, we provide a car and pay its insurance.',
  },
}

export function isProgramId(v: unknown): v is ProgramId {
  return typeof v === 'string' && (PROGRAM_IDS as readonly string[]).includes(v)
}

/** The tenant's program, defaulting legacy records to the Effort Exchange. */
export function programOf(t: { program?: ProgramId | null } | null | undefined): ProgramId {
  return t?.program && isProgramId(t.program) ? t.program : DEFAULT_PROGRAM
}

/** Whole-number percent for display, e.g. 0.3 → 30. */
export function pct(rate: number): number {
  return Math.round(rate * 100)
}

/** "30% rent + 10% car", "40% rent", "10% car" — human summary of what's collected. */
export function rateSummary(program: ProgramId): string {
  const { rentRate, carRate } = PROGRAMS[program]
  const parts: string[] = []
  if (rentRate > 0) parts.push(`${pct(rentRate)}% rent`)
  if (carRate > 0) parts.push(`${pct(carRate)}% car program`)
  return parts.join(' + ')
}

// ---- Available rent funds (outside-landlord programs) -------------------------
//
// Rent collected but not yet paid to the landlord stays with edynsgate as the
// tenant's AVAILABLE RENT FUNDS. Business rules (2026-11-14): it is never
// refunded; it covers future rent (shortfalls, a job change); and once the
// reserve beyond this month's rent reaches UPGRADE_RESERVE_MONTHS of rent, staff
// may offer the tenant a nicer home (higher housing tier: bigger, better
// appliances, nicer area).

/** Months of rent held in reserve (beyond this month's) before a tenant is upgrade-ready. Adjust here. */
export const UPGRADE_RESERVE_MONTHS = 2

/** True when the reserve (available funds beyond this month's rent) reaches the upgrade threshold. */
export function isUpgradeReady(reserveCents: number, monthlyRentCents: number): boolean {
  return monthlyRentCents > 0 && reserveCents >= UPGRADE_RESERVE_MONTHS * monthlyRentCents
}

// ---- Home + car TIERS: qualifying settings (owner-approved 2026-12-16) -------
//
// Tiers decide WHICH home or car a family may be placed in. They NEVER change
// what the family pays — payments stay 40% / 30% / 10% of pay (rates above).
// Full rules: docs/plans/tiers.md. Pure math lives in lib/tier-rules.ts; the
// band tables in lib/tiers.ts (homes) and lib/car-tiers.ts (cars).
//
// Rule 1 (qualifying): an item's PROGRAM VALUE spread over its term must be at
// most QUALIFY_INCOME_PERCENT of verified monthly income:
//   home: programValue / HOME_TERM_MONTHS ≤ 10% of income  → max home = 36 × income
//   car:  programValue / CAR_TERM_MONTHS  ≤ 10% of income  → max car  = 12 × income

/** Share of verified monthly income (whole percent) an item's value-per-month may use. */
export const QUALIFY_INCOME_PERCENT = 10
/** Months a home's program value is spread over for qualifying (30 years). */
export const HOME_TERM_MONTHS = 360
/** Months a car's program value is spread over for qualifying (10 years). */
export const CAR_TERM_MONTHS = 120
/** A home's program value defaults to its purchase cost × this (admin may override). */
export const PROGRAM_VALUE_MARKUP = 1.5
/** Cars are placed this many tiers below the highest car tier the family qualifies for (floor 0). */
export const CAR_TIERS_BELOW_MAX = 2
/** A car can only be assigned with a third-party valuation at most this many days old. */
export const VALUATION_MAX_AGE_DAYS = 30

/** Program ids with an outside landlord (rent forwarded by staff) — for DB queries. */
export const OUTSIDE_LANDLORD_PROGRAMS = PROGRAM_IDS.filter((id) => PROGRAMS[id].outsideLandlord)

// ---- Car program ------------------------------------------------------------

/** Default months of car-program payments before edynsgate provides a car (admin can go earlier/later). */
export const CAR_TRUST_MONTHS = 3

/** Date the trust period ends, counted from the first car payment (null before any payment). */
export function carEligibleOn(firstCarPaymentAt: Date | null | undefined): Date | null {
  if (!firstCarPaymentAt) return null
  const d = new Date(firstCarPaymentAt)
  d.setMonth(d.getMonth() + CAR_TRUST_MONTHS)
  return d
}

/**
 * True once the trust period has ended. Reads the clock, so call it from a
 * server action or a page's data-loading code — not inside JSX (React purity).
 */
export function carTrustComplete(firstCarPaymentAt: Date | null | undefined): boolean {
  const eligible = carEligibleOn(firstCarPaymentAt)
  return eligible !== null && eligible.getTime() <= Date.now()
}

// ---- Money math ---------------------------------------------------------------

/**
 * Housing is "affordable" when rent is at most 30% of monthly income. Used for
 * the enrollment warning, the shortfall email and the affordable-homes list.
 */
export const AFFORDABLE_RENT_RATE = 0.3

const DRAFTS_PER_YEAR: Record<BillingFrequency, number> = { weekly: 52, biweekly: 26, monthly: 12 }

/** Convert a monthly dollar amount to the per-draft amount for a frequency (rounded to cents). */
export function perDraftFromMonthly(monthlyDollars: number, frequency: BillingFrequency): number {
  return Math.round(((monthlyDollars * 12) / DRAFTS_PER_YEAR[frequency]) * 100) / 100
}

/**
 * Suggested per-draft collection for a program, in dollars, split into its rent
 * and car parts. Admins can still edit the figures before starting collection.
 *
 * Teaching note: income is stored monthly, but drafts can be weekly/biweekly.
 * Before programs existed the monthly 40% was pre-filled for every frequency,
 * which over-collected ~4x on weekly drafts — this conversion fixes that.
 */
export function splitForIncome(
  program: ProgramId,
  monthlyIncome: number,
  frequency: BillingFrequency,
): { rent: number; car: number } {
  const { rentRate, carRate } = PROGRAMS[program]
  return {
    rent: perDraftFromMonthly(monthlyIncome * rentRate, frequency),
    car: perDraftFromMonthly(monthlyIncome * carRate, frequency),
  }
}

/** Per-draft cap per component — a typo guard (cents typed as dollars), not a policy limit. */
export const MAX_DRAFT_COMPONENT_DOLLARS = 20_000

export type ProgramAmounts = {
  rentCents: number
  carCents: number
  /** rent + car — what gets grossed up with withProcessingFee. */
  baseAmountCents: number
  /** Stored on billing + Stripe price metadata; omitted for rent-only (Effort Exchange). */
  split?: { rentCents: number; carCents: number }
}

/**
 * Read the admin-entered per-draft amounts (`rentAmount`, `carAmount`, dollars)
 * for a program. Server-side gate for every rent form (start / adjust / restart):
 * a component the program doesn't have must be empty/zero, one it has must be > 0.
 */
export function parseProgramAmounts(
  fd: FormData,
  program: ProgramId,
): { ok: true; amounts: ProgramAmounts } | { ok: false; error: string } {
  const def = PROGRAMS[program]
  const read = (k: string): number | null => {
    const s = String(fd.get(k) ?? '').trim()
    if (s === '') return 0
    const n = Number(s)
    return Number.isFinite(n) && n >= 0 && n <= MAX_DRAFT_COMPONENT_DOLLARS ? n : null
  }
  const rent = read('rentAmount')
  const car = read('carAmount')
  if (rent === null || car === null) return { ok: false, error: 'Enter amounts in dollars (up to $20,000 each).' }
  if (def.rentRate > 0 && rent <= 0) return { ok: false, error: `Enter the rent amount (${pct(def.rentRate)}% of pay).` }
  if (def.rentRate === 0 && rent > 0) return { ok: false, error: `${def.label} has no rent component.` }
  if (def.carRate > 0 && car <= 0) return { ok: false, error: `Enter the car program amount (${pct(def.carRate)}% of pay).` }
  if (def.carRate === 0 && car > 0) return { ok: false, error: `${def.label} has no car program component.` }

  const rentCents = Math.round(rent * 100)
  const carCents = Math.round(car * 100)
  return {
    ok: true,
    amounts: {
      rentCents,
      carCents,
      baseAmountCents: rentCents + carCents,
      split: def.carRate > 0 ? { rentCents, carCents } : undefined,
    },
  }
}

/** Max monthly rent that counts as affordable for an income (dollars). */
export function affordableRentFor(monthlyIncome: number): number {
  return Math.floor(monthlyIncome * AFFORDABLE_RENT_RATE * 100) / 100
}

/** True when the stated rent is above 30% of monthly income (both in dollars). */
export function rentExceedsAffordable(monthlyRent: number, monthlyIncome: number): boolean {
  return monthlyIncome > 0 && monthlyRent > affordableRentFor(monthlyIncome)
}
