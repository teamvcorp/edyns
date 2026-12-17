# CODEMAP — reuse map, duplication & review findings

> **Purpose:** read this before writing code so you reuse existing helpers instead of
> re-implementing them. `README.md` covers architecture/env/business rules; this file
> covers *what already exists and where*. Keep it current when you add/remove helpers.
>
> Last full review: 2026-10-30 (commit `2ae8fcb`).

---

## 1. Where to find things (lib/)

All `lib/*.ts` are `server-only` **except** `format.ts`, `tiers.ts`, `car-tiers.ts`, `tier-rules.ts`, `programs.ts`, `fees.ts` and `sister-programs.ts` (safe in client components).

**Tests:** `npm test` (Vitest, `lib/*.test.ts`, `scripts/lib/*.test.mjs`) — pure functions only, no DB.

| Need | Use | File |
|---|---|---|
| DB handle | `getDb()` | `lib/mongodb.ts` |
| Auth gate in page/action | `requireRole(role, loginPath, {allowMustReset?})`, `requireSession(loginPath)`, `getCurrentSession()` (DB-validated: account exists + `sessionVersion` match + live `mustReset`) | `lib/dal.ts` |
| Auth gate in Route Handler | `sessionWithRole(...roles)` → session or null (return 401) — **never use raw `getSession()` for auth** | `lib/dal.ts` |
| Login page bounce | `redirectIfSignedIn(role, portal)` (proxy no longer does this — it would loop on revoked cookies) | `lib/dal.ts` |
| Session cookie | `createSession`, `getSession`, `deleteSession`, `decrypt` (proxy) | `lib/session.ts` |
| Encrypt a secret at rest | `encryptString` / `decryptString`, `encryptBuffer` / `decryptBuffer` (AES-256-GCM, `EE_ENCRYPTION_KEY`) | `lib/crypto.ts` |
| Compare secrets | `safeEqual(a, b)` (constant-time) | `lib/crypto.ts` |
| **Uncaught errors** (render / action / route / proxy) | `onRequestError` in `instrumentation.ts` → `[unhandled]` log line with `digest` + route pattern (never the real URL). Error pages `app/error.tsx` / `app/global-error.tsx` show the digest as "Reference" and report browser crashes via `useErrorReport` (`components/site/error-report.tsx`) → `POST /api/client-error` (rate-limited) → `[client-error]` log line | `instrumentation.ts` |
| **Log a caught error** | `logError(ctx, err, {ids})` for failures, `logWarn(ctx, msg, {ids})` for expected rejections. Strips Plaid secrets / Mongo PII. **Never `console.error(err)` in server code; never an empty `catch {}`.** Pass ids, not emails/names. | `lib/log.ts` |
| Classify an upload by its bytes | `sniffFileType(buf)`, `IMAGE_TYPES`, `EXTENSION` (never trust browser MIME/filename) | `lib/files.ts` |
| Repair requests | `repairablePropertiesFor(session)` (**the** eligibility check), `checkRepairPhotos`, `createRepairRequest`, `listRepairsForProperties` + `toPartnerView`, `listRepairsByRequester`, `listAllRepairs`, `setRepairStatus`, `cancelOwnRepair`, `canViewRepair`, `readRepairPhoto`; actions in `app/actions/repairs.ts`; photo route `app/api/repairs/[id]/photos/[n]` | `lib/repairs.ts` |
| Paystubs (admin-only, encrypted in Mongo, no URL) | `savePaystubFile`, `readPaystubFile`, `deletePaystubFile`, `sniffPaystubType`; viewer route `app/admin/tenants/[id]/paystub` | `lib/paystubs.ts` |
| Throttle | `rateLimit({key,limit,windowMs})`, `getClientIp()` | `lib/ratelimit.ts` |
| Validate a Blob URL | `isBlobImageUrl(u)` (https + `*.public.blob.vercel-storage.com`) | `lib/property-input.ts:32` |
| Parse property form | `parsePropertyForm(formData, {admin?})` | `lib/property-input.ts` |
| Money | `formatCurrency` (whole dollars), `formatCents(cents)` (exact — use for charges), `formatNumber`, `formatAddress` | `lib/format.ts` |
| **Home tier bands** (0–6, by program value, cents, upper bound inclusive; **top band `openEnded`** = "$250,001+", its `maxCents` is only a reference top) | `TIERS`, `MIN_TIER`, `MAX_TIER` (6), `tierLabel(t)`, **`tierText(t)`** ("Tier 3 · Duplex / small house" or "Tier pending" — use for ALL tier display) | `lib/tiers.ts` |
| **Car tier bands** (0–5, by value only — never make/model; **top band `openEnded`** = "$30,001+") | `CAR_TIERS` (+ `typical` help text), `carTierLabel(t)`; admin-only range text `tierRangeText(kind, t)` in `lib/tier-rules.ts` | `lib/car-tiers.ts` |
| **Tier rules** (pure, integer cents; docs/plans/tiers.md) | `homeTierForValue`, `carTierForValue`, `maxHomeValue` (36×), `maxCarValue` (12×), `qualifiesForHome/Car`, `highestHomeTierFor` (→ tier, fullTier, partial), `carTierFor` (→ highestTier, placementTier "2 below"), `defaultProgramValue` (1.5× cost), `verifiedIncomeCents(employment)` (verified only), `isTierUpgradeReady`, `isValuationFresh`/`valuationCutoff`, `checkCarPlacement` (rules 1+5 at assignment), `parseDollarsToCents` (form input → cents). Settings (`QUALIFY_INCOME_PERCENT`, `HOME_TERM_MONTHS`, `CAR_TERM_MONTHS`, `PROGRAM_VALUE_MARKUP`, `CAR_TIERS_BELOW_MAX`, `VALUATION_MAX_AGE_DAYS`) live in `lib/programs.ts`. Server re-runs these on every write; client use = preview only. | `lib/tier-rules.ts` |
| Home value form fields (admin) | `parseHomeValueFields(cost, value, {requireValue})` (server); UI `HomeValueFields` + `homeValueDefaults` (`components/admin/home-value-fields.tsx`, live tier preview) | `lib/property-input.ts` |
| Car valuations (admin-only) | `recordCarValuation` (history in the car doc; newest by `valuedAt` sets `programValueCents`/`tier`/`lastValuedAt`) in `lib/cars.ts`; encrypted reports `saveValuationReport`/`readValuationReport` (`lib/car-valuations.ts`), viewer route `app/admin/cars/[id]/valuations/[valuationId]`; action `recordCarValuationAction`; UI `CarValuationForm` | `lib/car-valuations.ts` |
| **Tenant programs (client-safe)** — rates, labels, money math | `PROGRAMS`, `programOf(t)` (legacy → effort_exchange), `isProgramId`, `rateSummary`, `pct`, `splitForIncome(program, monthlyIncome, frequency)` (monthly→per-draft), `perDraftFromMonthly`, `affordableRentFor`, `rentExceedsAffordable`, `AFFORDABLE_RENT_RATE`, `OUTSIDE_LANDLORD_PROGRAMS`, `CAR_TRUST_MONTHS`, `carEligibleOn`, `carTrustComplete` (reads clock — not in JSX). Check program **flags** (`outsideLandlord`, `carRate`, `managedHousing`), never ids. **Never hard-code 40%/30%/10%.** | `lib/programs.ts` |
| Tenant application form parsing (self + admin) | `parseTenantForm(fd, {mode, overrides})` → `{values, errors, password, program, input?, lease?}`; also `isEmail`, `EMAIL_RE`, `formStr`, `num`, `parsePeople` | `lib/tenant-input.ts` |
| Program amounts from a rent form | `parseProgramAmounts(fd, program)` → `{rentCents, carCents, baseAmountCents, split?}` (posts `rentAmount`/`carAmount`); UI: `ProgramAmountFields` (`components/admin/program-amount-fields.tsx`) | `lib/programs.ts` |
| **Program ledger** (append-only; `rent` bucket = HELD for outside landlords, `car` bucket = payment LOG, kept by edynsgate) | `recordLedgerEntry` (idempotent on `ref`), `recordInvoiceDeposits`, `balancesFor` (→ rent held/paid + `carPaymentCount`, `firstCarPaymentAt`), `balancesForTenants`, `listLedger`, `sumBetween`, `hasLedgerRef`; adjustments are rent-only; actions `recordLandlordPaymentAction`, `recordLedgerAdjustmentAction` (`app/actions/program-funds.ts`); list page `app/admin/landlord-payments` | `lib/program-ledger.ts` |
| Rent/car split of a paid invoice | `invoiceRentSplit(invoice)` (reads Stripe price metadata; basil `pricing.price_details.price`) | `lib/stripe.ts` |
| Own-landlord monthly shortfall + available rent funds | `computeShortfall(tenant, now)`, `rentFunds(tenant)` (available / reserve / `upgradeReady` via `isUpgradeReady` + `UPGRADE_RESERVE_MONTHS` in lib/programs.ts), `monthKey(d)`; notice storage `setShortfallNotice` / `setShortfallSession` / `markShortfallPaid` (`lib/tenants.ts`); cron `app/api/cron/rent-shortfall`; tenant action `payShortfallAction`; webhook routes `metadata.type: 'rent_shortfall'` | `lib/shortfall.ts` |
| Affordable homes (rent ≤ 30% of income) | `affordablePropertiesFor(monthlyIncome, limit)` — needs admin-set `property.monthlyRent` (USD); occupied homes via `listOccupiedPropertyIds()` | `lib/affordable-homes.ts` |
| Car program assignments (program-owned car, edynsgate or the nonprofit, + insurance; active → returned; one active per tenant via partial unique index; `carId` links a fleet car — **required for new assignments since tiers**; tier snapshot `tierAtAssignment`/`programValueCentsAtAssignment`/`placementTier`/`override` admin-only) | `assignCar`, `getActiveCar`, `getCarAssignment`, `listCarAssignments`, `returnCar`; actions `assignCarAction` (enforces trust period unless "early"; tier rules via `checkCarPlacement`; catalog `carId` reserved atomically via `markCarAssigned(id, {programValueCents, now})` which re-checks value + 30-day valuation, released on failure; settles the tenant's car request) / `returnCarAction` (→ `markCarAvailable`) in `app/actions/car-assignments.ts`; UI `components/admin/car-assignment-forms.tsx` | `lib/car-assignments.ts` |
| **Car fleet catalog** (admin-only adds, program must OWN the car; `draft → available ⇄ assigned → retired`; public sees `available` only) | `createCar`, `updateCar` (assigned status owned by assign/return), `getCar`, `listAllCars`, `listAvailableCars`, `countCarsByStatus`, `markCarAssigned`/`markCarAvailable` (atomic), `recordCarValuation`, **`toPublicCar`** (allow-list — public pages must use it; no VIN/plate/source/value/valuations — tier number only), `carTitle`; form parsing `parseCarForm` (`lib/car-input.ts`); client-safe option lists `lib/car-options.ts`; actions `app/actions/cars.ts`; admin `/admin/cars` (+ requests), public `/cars`, `/cars/[id]`; UI `components/admin/car-edit-form.tsx`, `components/cars/*` | `lib/cars.ts` |
| Car requests ("Request this car"; one pending per tenant via partial unique index) | `createCarRequest`, `getPendingCarRequest`, `listPendingCarRequests`, `countPendingCarRequests`, `closeCarRequest` (tenant-scoped withdraw), `settleRequestOnAssign`; actions `requestCarAction`/`withdrawCarRequestAction`/`declineCarRequestAction` | `lib/car-requests.ts` |
| **Dealer car offers** (partner `partnerType: 'dealer'`; donate or sell; `pending → accepted → received → catalog car`, or declined/withdrawn) | `createCarOffer`, `getCarOffer`, `listCarOffersByPartner`, `listAllCarOffers`, `countPendingCarOffers`, `acceptCarOffer`/`declineCarOffer`/`markCarOfferReceived`/`withdrawCarOffer` (atomic moves), `linkCarOfferToCar`; actions `app/actions/car-offers.ts` (dealer gate reads partnerType from DB); dealer portal `/partners/cars`; admin `/admin/car-offers`; "Add to catalog" = `/admin/cars/new?offer=` (received only). Payments + IRS 1098-C are off-app. | `lib/car-offers.ts` |
| Image URL list from an uploader form | `parseBlobUrlList(json, max)` (keeps only our Blob URLs) — used by property, car and car-offer forms | `lib/property-input.ts` |
| Mongo `null` → `undefined` for optional fields | `withoutNulls(obj)` (driver stores undefined as null) — used in car/offer mappers | `lib/mongodb.ts` |
| **Per-paycheck collection** (flag `PAYCHECK_COLLECTION_ENABLED`) | `syncTenantDeposits`, `syncByPlaidItem`, `classifyDeposit` (pure), `splitDeposit`, `collectDeposit`, `collectQueuedForTenant`, `markCollection{Processing,Succeeded,Failed}`, `handleCollectionDispute`, `includeDeposit`/`ignoreDeposit`, `buildAuthorizationText`, `tenantOwes`, `monthlyDepositTotals`, `accountMismatchAllowedForTesting`; actions `app/actions/paychecks.ts`; bank link token route `app/api/tenants/plaid/bank-link-token`; cron `app/api/cron/paycheck-sync` | `lib/paychecks.ts` |
| Book one tenant payment (invoice OR paycheck debit) | `recordTenantPayment({tenant, ref, rentCents, carCents, paidAt})` → partner equity (managed) or program ledger; `DEFAULT_EQUITY_SHARE_PERCENT` | `lib/tenant-payments.ts` |
| Plaid bank link / sync / statements | `createBankLinkToken` (transactions + statements consent, update mode), `syncAllTransactions` (cursor + mutation restart), `getItemAccount`, `listStatements`, `downloadStatement`, `plaidErrorCode` | `lib/plaid.ts` |
| Bank statements (encrypted, 180-day purge) + AI reading | `fetchStatementsForTenant`, `listStatementsForTenant`, `readStatementFile`, `purgeOldStatements`; AI: `analyzeTenantStatements`, `summarizeTenantStatements` (Claude extracts lines, code totals) in `lib/statement-reader.ts`; viewer `app/admin/tenants/[id]/statements/[statementId]` | `lib/statements.ts` |
| Stripe paycheck debit | `createPaycheckPaymentIntent` (bank-only, off-session, idempotent), `getBankAccountLast4` | `lib/stripe.ts` |
| **Program changes** (tenant requests → admin approves) | `requestProgramChangeAction`, `withdrawProgramChangeAction`, `approveProgramChangeAction` (switches program, re-prices fixed drafts via adjustRentSubscription; blocks while a car is assigned), `declineProgramChangeAction` in `app/actions/program-change.ts`; model `createProgramChangeRequest`/`decideProgramChange`/`setTenantProgram` (`lib/tenants.ts`); landlord rules shared via `parseLandlordFields`/`readLandlordValues` (`lib/tenant-input.ts`); pending lease slot (`saveLeaseFile(…, 'pending')`, `promotePendingLease`, `discardPendingLease`; viewer `?pending=1`) | `app/actions/program-change.ts` |
| Tenant bank management | switch paycheck account (`completeBankLink` clears authorization + pauses with ACCOUNT_CHANGED_REASON; re-authorizing resumes only that pause), `disconnectBankAction` (refused while paycheck mode active), `updatePaymentAccountAction` (Stripe Checkout SETUP, instant verification, webhook `metadata.type: 'payment_method_update'`), income re-verify removes the old Plaid Item (`completePlaidLink`) | `app/actions/paychecks.ts` |
| Staff notice email | `sendStaffNotice({subject, body, link})` → ALERT_EMAIL / FROM_EMAIL | `lib/email.ts` |
| Validate an upload before storing | `checkUpload(file, maxBytes)` → bytes + sniffed type, or `missing/too-big/bad-type` | `lib/files.ts` |
| Leases (own_landlord; encrypted in Mongo, no URL) | `saveLeaseFile`, `readLeaseFile`, `MAX_LEASE_BYTES`; metadata via `recordLeaseUpload` (`lib/tenants.ts`); viewer route `app/admin/tenants/[id]/lease` | `lib/leases.ts` |
| VA Corp sister programs (client-safe) | `SISTER_PROGRAMS`, `SisterProgram` — feeds footer, home cards (`app/page.tsx` icon map), layout JSON-LD `sameAs`. Never hard-code the list elsewhere. | `lib/sister-programs.ts` |
| Business constants | `APPLICATION_FEE_CENTS`, `COLLECTION_RATE`, `REQUIRED_WEEKLY_HOURS` | `lib/stripe.ts` |
| Fee gross-up (client-safe) | `withProcessingFee`, `processingFeeCents` (also re-exported by `lib/stripe.ts`) | `lib/fees.ts` |
| Stripe client | `getStripe()`; import helpers `fetchCustomerForImport`, `fetchSubscriptionForImport`; `invoiceSubscriptionId(inv)` | `lib/stripe.ts` |
| Plaid | `getPlaid`, `createUserToken`, `createIncomeLinkToken`, `exchangePublicToken`, `removePlaidItem`, `verifyPlaidWebhook` | `lib/plaid.ts` |
| Income math | `readIncome({userToken,selfEmployed,claimedHourlyRate})`, `impliedWeeklyHours` | `lib/income.ts` |
| Email | `sendEmail` + typed senders (credentials, welcome-back, invite, approval, verification-reset, security alert, equity report, 3 invoice emails). Private: `escapeHtml`, `invoiceButton` | `lib/email.ts` |
| Users (partners carry `partnerType` 'property' \| 'dealer', missing = property; `isPartnerType`; NOT in the session cookie) | `getSessionState` (DAL), `findUserByEmail`, `isEmailTaken`, `verifyCredentials`, `createUser`, `registerPartner`, `resetUserPassword`, `setUserPassword`, `findPartnerById`, `findPartnerByStripeAccountId`, `setStripeAccountId`, `listPartners`, `updatePartner`, `deletePartner` | `lib/users.ts` |
| Tenants | lookups `getTenantBy{UserId,Id,SubscriptionId,StripeCustomer,PlaidItem,PlaidUserId}`; mutations — **note:** some keyed by `userId`, some by `tenantId` (check signature!) | `lib/tenants.ts` |
| Properties | `create/createAsAdmin/transfer/get/list*/approve/reject/update/adminDelete`, `propertyCountsByPartner`. **`Property` never carries `programValueCents`/`purchaseCostCents`** and its `tier` is DERIVED (undefined = "Tier pending"); admin pages use `getAdminPropertyById` / `listAllProperties` (→ `AdminProperty`). Tier is derived inside the DB layer on every write — never pass one in. | `lib/properties.ts` |
| Equity ledger (source of truth) | `recordRentEquity`, `totalEquityCentsByPartner`, `equityCentsByProperty`, `repricePropertyEquity` | `lib/equity.ts` |
| Payouts | `createPayoutRequest`, `createPaidPayout`, `markPayoutPaid/Declined/ReversedByTransfer`, `totalPaidCentsByPartner`, `pendingCentsByPartner` | `lib/payouts.ts` |
| Invites | `createInvite`, `reissueInvite`, `getValidInviteByToken`, `claimInvite` (atomic), `releaseInvite` | `lib/invites.ts` |
| Project invoices | `createInvoice` … `recordInvoicePayment`, `subtotalOf`, `hasOutstandingBalance` | `lib/invoices.ts` |
| Move-ins | `createMoveInRequest`, `hasActiveRequest`, `setRequestStatus`, `list*` | `lib/moveins.ts` |
| Revenue dashboard | `getRevenueOverview()` | `lib/revenue.ts` |

⚠️ Name clash: `PaymentStatus` exists in both `lib/invoices.ts` and `lib/revenue.ts` with different values.

## 2. Server actions (app/actions/) — all gated

Every exported action that touches data calls `requireRole` first, except intentionally public ones:
login/enroll (IP rate-limited) and `/invoices/[token]` actions (token + IP/token throttle).
Gate quirks: `setPasswordAction` uses raw `getSession()`; `reverseMoveInAction`/`evictMoveInAction`
rely on the private `undoMoveIn` helper's gate — keep an inline gate if refactoring.

**Rule for new actions:** first line = `await requireRole(...)`. Server actions are public POST endpoints.

## 3. UI building blocks (components/)

- Primitives: `components/elements/` — `Button`/`ButtonLink`/`PlainButton`, `Card`, `Container`, `Heading`/`Subheading`, `Text`, `Eyebrow`, `Link`, `Section`, `Breadcrumbs`, `Main`.
- **Input styles:** `components/elements/input.ts` → `inputClass`, `inputClassInline` (16px on mobile = no iOS zoom).
- Shells: `PortalShell` (site/), `AuthShell` (auth/).
- Uploads: `ImageUploader({label,multiple?,value,onChange,pathPrefix?,uploadUrl?})` (partners/) — reusable. Token route `/api/partners/upload` allows partner + admin and does NOT restrict `pathPrefix` (prefixes in use: properties, cars, car-offers).
- Form fields: `Field`, `SelectField` (`components/elements/field.tsx`).
- Site photos: `public/images/*.jpg`, static-imported (`placeholder="blur"`, hero uses `preload`).
- Forms: `LoginForm`, `EnrollForm`, `TenantEnrollForm`, `SetPasswordForm`; admin forms in `components/admin/`.

## 4. Known duplication (extract before adding a 3rd copy)

| # | Duplicate | Proposed home |
|---|---|---|
| D1 | Private `Field` component ×5 (partner-edit, property-edit, enroll, tenant-enroll, property-form) | **Shared `Field`/`SelectField` now exist in `components/elements/field.tsx`** (car + offer forms use them) — migrate the 5 old copies when touched |
| D2 | Label class string ~23× | `labelClass` in `elements/input.ts` |
| D4 | `emailRe` ×4 left (admin.ts, admin-invites.ts, invoices.ts, partners.ts) — tenant actions now use `isEmail` | import `isEmail` from `lib/tenant-input.ts` |
| D5/D6 | `num()` left in `lib/property-input.ts`; `parsePeople()` resolved | `num` in `lib/tenant-input.ts` |
| D7/D8 | Partner form validation copied between self-enroll and admin-create (tenant side resolved → `parseTenantForm`) | `validatePartnerForm` |
| D9 | `String(formData.get(k) ?? '').trim()` still in most actions | `formStr(fd, k)` in `lib/tenant-input.ts` |
| D10 | `baseUrl` ×7, **inconsistent trailing-slash strip** | `lib/env.ts` |
| D11 | Cents formatting `$${(c/100).toFixed(2)}` ×5+ — `formatCents` now exists; migrate old sites | `lib/format.ts` |
| D12/D13 | Email HTML wrapper + CTA button repeated in `lib/email.ts` | `emailLayout()`, `emailButton()` |
| D14 | Stripe Connect transfer block ×2 (`admin.ts:761`, `:821`) | `transferToPartner()` |
| D15 | Available balance (equity − paid − pending) ×4 | `availableCentsByPartner()` in `lib/payouts.ts` |
| D16 | Default equity share `10` ×4 | export `DEFAULT_EQUITY_SHARE_PERCENT` from `lib/equity.ts` |
| D17 | Stripe customer create + attach ×2 (`tenants.ts`) | `ensureStripeCustomer()` |
| D21 | `PropertyOption`/`PartnerOption` types with different shapes | shared types file |
| D22 | `requireRole('admin','/admin/login')` ×38 | `requireAdmin()` in `lib/dal.ts` |
| — | ~120 `ObjectId.isValid` + `new ObjectId` pairs; some userId writes skip the check | `toObjectId(id) → ObjectId \| null` |

Inconsistent action return shapes (`{error}`, `{error,ok}`, `{errors,values,message}`, redirect `?error=`) — consider one `ActionState` type for new code.

## 5. Policy decisions (2026-10-30 — don't undo)

- **Tenants verify income through Plaid only.** No tenant document upload exists. Admins may upload a paystub as a last
  resort (`uploadPaystubAction`), stored encrypted in Mongo; admin then records income with the manual income form.
  Rent setup requires `employment.verified` (a paystub alone is not enough).
- **Uploads accept files, never links.** Images must pass `isBlobImageUrl` (our Blob store); paystubs go as bytes to a
  Server Action and are type-checked by magic bytes.
- **Linking an existing Stripe `acct_` is admin-only** (`linkPartnerStripeAccountAction`, rejects ids already linked to
  another partner). Partners can only create accounts via Stripe-hosted onboarding.
- **Repair requests (2026-11-01):** partners only for their own `approved` properties; tenants only for
  `currentPropertyId` (the home they live in / pay rent on). Partners see all requests on properties they currently own
  (looked up by property, so ownership transfers move visibility), with tenant identity stripped. Photos encrypted in
  Mongo (max 3, 4 MB total), served only via the auth-checked route; requester, owning partner and admin may view.
- **Sessions are revocable:** password change/reset bumps `users.sessionVersion`; admin sessions last 8h.

## 6. Review findings (2026-10-30)

Fixed 2026-10-30: Mongo client leak, public paystubs, unvalidated upload URLs, partner acct_ linking, session revocation,
admin/cron timing-safe compares, `mustReset` in DAL, rate-limit index + logging, raw provider errors in API responses,
invoice token/note validation, self-employed input iOS zoom. Every caught error now logged via `lib/log.ts` (client components log to the browser console).

Still open:

| | Finding | Where | Fix |
|---|---|---|---|
| 🟠 | Admin = single shared password, no MFA | `app/actions/auth.ts` | Per-admin accounts + MFA (larger project) |
| 🟡 | Legacy tenant paystubs still on public Vercel Blob | `tenants.paystub.url` records | Admin re-uploads, then delete old blobs in Vercel dashboard |
| 🟠 | `npm audit --omit=dev` (2026-12-16): 14 advisories incl. critical in direct deps `next` 16.2.7 and `mongodb`, high in `zod` | `package.json` | Review `npm audit`, bump patch/minor versions on a branch, re-run build + tests |
| 🟡 | Pre-existing lint errors: setState in effect | `components/tenants/plaid-verify-button.tsx:51,76`, `plaid-oauth-return.tsx:22` | Refactor effects |

Good already: webhook signature checks (Stripe, Identity, Plaid w/ timing-safe), bcrypt w/ dummy-hash timing defense,
AES-GCM token encryption, `server-only` on lib, rate limits on login/signup/Plaid, invite claim is atomic,
HTML escaping in emails, idempotent transfer/equity writes.

## 7. Rent changes & credits (built 2026-11-01)

Admin tenant page → Rent collection card. Actions in `app/actions/rent.ts`; Stripe calls in `lib/stripe.ts`
(`adjustRentSubscription`, `addCustomerCredit`, `getRentSubscriptionState`, `getCustomerCreditCents`, `RENT_INTERVALS`).
Stripe behaviour relied on: **`docs/vendor/stripe-rent-billing.md`**.

Decisions (don't undo):
- Changes take effect on the admin-chosen next draft date — **no proration** (`trial_end` re-anchors the cycle).
- Imported subscriptions can be adjusted; afterwards the app manages them (`billing.imported` cleared, fee gross-up applied).
- Credits (cash/check/… paid outside Stripe) go on the Stripe **customer balance** and reduce the next draft(s).
  **Partner equity still accrues**: the webhook credits equity on any paid invoice with `total > 0`, including ones
  covered by credit. Therefore the property page's "Record cash rent payment" refuses tenants on Stripe rent
  (`?cash=use-credit`) — recording both would double-count equity.
- **Restart canceled rent** (`restartRentAction`): Stripe can't reactivate a canceled subscription, so a NEW one is
  created via the shared `createRentSubscription` (also used by first-time setup). Refuses unless `subscriptionEnded()`
  confirms the old sub is over (no double billing). Payment method falls back to the Stripe customer's default
  (imported tenants never had one saved locally). Old billing archived in `tenant.previousBillings` (atomic swap).
- **Manual Stripe link** (`linkStripeAction`, "Stripe link" card on the admin tenant page): link an existing `cus_`
  and optional `pm_` for tenants who pay through Stripe outside the in-app checkout. Payment method must already be
  attached to that customer (`resolveCustomerPaymentMethod`); customer can't be linked to two tenants or swapped under
  live rent; live subscriptions are re-pointed to the linked method. Labels via `describePaymentMethod` (last 4 only).
- **Pause / resume** (`pauseRentAction` / `resumeRentAction`): prefer over cancel + restart. Stripe
  `pause_collection: { behavior: 'void', resumes_at? }` — drafts voided, tenant not charged, no equity. `billing.pause`
  records `source` ('admin' | 'income_check'); income-check pauses still need "Reconfirm income & resume". Webhook
  `customer.subscription.updated` → `syncPauseFromStripe` makes Stripe the source of truth (auto-resume date,
  dashboard pauses). Admin resume updates locally only after Stripe confirms.
- Every admin Stripe mutation uses a form nonce as the idempotency key; audit trail in `tenant.billingHistory` /
  `tenant.rentCredits`; tenant is emailed on every change/credit.

## 8. Next planned work

- (none queued)
