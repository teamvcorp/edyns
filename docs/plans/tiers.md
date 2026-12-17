# Plan: home and car tiers (branch `feat/tiers`)

Spec: owner-approved 2026-12-16 (tier-spec-DRAFT.md, pasted into Claude Code). Plan + decisions recorded
2026-12-16. **Not committed / not merged until the owner says so.** Owner note: tiers must NOT break
existing functions (payments, Stripe, ledger, paycheck collection, move-in/car requests stay as they are).

## Rules (owner-approved — don't change without asking)
1. Qualify: home programValue/360 ≤ 10% verified monthly income (max = 36× income); car programValue/120 ≤ 10%
   (max = 12× income). Settings in lib/programs.ts.
2. Payments never depend on value (40% / 30% / 10% unchanged).
3. Every home/car: admin-only purchase cost + programValue. Homes default programValue = 1.5× cost
   (PROGRAM_VALUE_MARKUP, admin may override). Cars: programValue = latest third-party valuation exactly.
4. Home placement: highest qualifying tier; upgrade needs higher qualifying tier AND reserve rule.
5. Car placement: CAR_TIERS_BELOW_MAX = 2 below highest qualifying tier, floor 0; seat override needs reason
   and must still pass rule 1.
6. Ownership / who keeps the car payment unchanged.

Home tiers 0–6 ($25k / $50k / $100k / $150k / $200k / $250k tops, inclusive; **tier 6 = $250,001+**).
Car tiers 0–5 ($7.5k / $12k / $18k / $24k / $30k tops; **tier 5 = $30,001+**). Never derive from make/model.

**Owner change 2026-12-16: top tiers are open-ended ("+")** because some families' incomes exceed the old
tops. Nothing is refused for being high; rule 1 (36× / 12× verified income) caps each family. The old tops
($300,000 / $40,000) stay in code only as REFERENCE tops for "fully qualifies for the band" — so the car
"2 below" count and the worked examples are unchanged ($50/hr → highest car tier 5 → placed in tier 3).
Valuation at EVERY assignment; assignment blocked unless a valuation ≤ VALUATION_MAX_AGE_DAYS (30) old,
checked inside the atomic reserve step.

## Owner decisions (2026-12-16)
- Branch `feat/tiers` for this work only (standing rule otherwise: commit on main).
- Public pages KEEP existing amounts (income to qualify, rent, "10% of pay"); never show program values or
  tier dollar ranges publicly.
- Homes not yet valued after migration show **"Tier pending"** (still listed, move-ins work; tier filter skips).
- Car assignment with no VERIFIED income → **blocked** ("Verify this tenant's income before assigning a car").

## Readings (noted in code comments)
- A family qualifies for a specific item when that item's programValue ≤ the family's max.
- Car "highest qualifying tier" = highest band whose TOP ≤ max car value (spec).
- `highestHomeTierFor` = band CONTAINING the max, flagged `partial` when max < band top ($15/hr → tier 2,
  only homes ≤ $81,900; else tier 1).

## Status (2026-12-16)
Built and committed on `feat/tiers` (owner OK 2026-12-16; not merged/pushed). Unit tests 45/45, `tsc` clean, `next build` OK, changed files lint-clean.
Migration dry run (2026-12-16, owner OK): `.env.local` points at the DEV database `edyns_dev`, which has 0 properties and 0 cars → nothing to apply there. Production NOT checked yet — run the same dry run against the production DB (separate env file) at go-live and review its list before any `--apply`.

Interpretations made while building (all CONFIRMED by owner 2026-12-16):
- **Off-catalog (free-text) car assignment removed** — the 30-day valuation rule needs a fleet record, so every
  car must be added to /admin/cars and valued before it's assigned. Existing free-text assignments still show and
  can be returned.
- Approving / saving an approved home now **requires a purchase cost or program value** (replaces "Choose a
  housing tier"). Editing a legacy approved home therefore asks for a value before it saves.
- ~~Values above the top band refused~~ — superseded: top tiers are open-ended (owner, 2026-12-16).
- Open-ended top tier counts as `partial` for every family (no ceiling → no income covers all of it), so the
  admin panel reads "Tier 6 — only homes up to $X; otherwise Tier 5".
- Family-size override: reason required + stored on the assignment + logged; seat counts are shown in the picker,
  but seats vs household size is staff judgment (no hard check — household size isn't reliable data today).
- Upgrade-ready (landlord-payments + tenant pages) now needs reserve rule AND verified income reaching a tier
  above `tenant.currentTier` (default 0). Unverified income → never upgrade-ready.
- Public car cards show "Car tier N"; /programs/car got one plain rule line (no dollars, no promises).

## Build
1. `lib/tier-rules.ts` (client-safe, cents): homeTierForValue, carTierForValue, maxHomeValue, maxCarValue,
   highestHomeTierFor, carTierFor, defaultProgramValue. Home bands in lib/tiers.ts (MAX_TIER 6); car bands
   in lib/car-tiers.ts.
2. Properties: programValueCents (+ admin purchaseCostCents); tier derived server-side on save/approve;
   form + review card show derived tier (no free picker). Move-in rule (incomeRequirement) unchanged.
3. Cars: tier, programValueCents, valuations[] (provider, date, cents, enteredBy, optional encrypted report
   like lib/leases.ts). toPublicCar stays allow-list (no cost/VIN/plate/valuations).
4. Assignment: valuation freshness in markCarAssigned filter; rule 1 + rule 5 server checks; override reason
   logged on the assignment; old→new tier shown on revaluation.
5. Admin tenant placement panel (max home/car value, tiers, seats). `isTierUpgradeReady` sibling;
   `isUpgradeReady` unchanged.
6. `scripts/migrate-tiers.mjs` — dry-run default (read-only), `--apply` writes + logs.
7. Vitest (dev dep) unit tests for the pure rules; lint, typecheck, build.
