# Plan: Car program visibility — catalog, browse, requests, dealer partners

Decided with the user 2026-12-05. **Status: built 2026-12-05** (all 7 steps). Smoke-tested public pages
on `next start`; full flow (add car → request → assign → return; dealer offer → catalog) still needs a
manual run in test data.

## Decisions
- **Catalog is admin-only.** edynsgate (or the nonprofit) must OWN a car before it is listed.
- **Browse cars is public** (like Browse homes). Only `available` cars are listed; assigned cars are hidden
  and reappear automatically when returned. VIN / plate / insurance are NEVER public.
- **Tenants request a car:** enrolled car-program tenants (`carRate > 0`, approved) can "Request this car" —
  one active request per tenant. Admin assigns after the trust period (existing `assignCarAction` rules).
- **Car Program page** at `/programs/car` (10%, CAR_TRUST_MONTHS trust period, insurance paid, program-owned,
  returned if payments stop) + Apply button.
- **Dealer partners** use the SAME partner sign-up/portal with `partnerType: 'dealer'`. Deal = **donate** cars
  (to the nonprofit) or **sell at a discount**. Dealers submit **car offers**; admin accepts/declines; after the
  car is owned, admin converts the offer into a catalog car.

## Build
1. `lib/cars.ts` — fleet catalog (`cars` collection): year, make, model, trim, color, mileage, seats,
   transmission, fuel, description, images (Blob URLs validated by `isBlobImageUrl`), status
   `available | assigned | retired`, admin-only `vin/plate`, `source` (donated/purchased + offer id).
   `toPublicCar()` strips admin fields. Input parsing in `lib/car-input.ts`.
2. Admin: `/admin/cars` list + new + `[id]` edit (ImageUploader reuse). Nav link.
3. Public: `/cars`, `/cars/[id]`, header + mobile "Browse cars".
4. Requests: `lib/car-requests.ts` (partial unique index: one `pending` per tenant). Tenant button on
   `/cars/[id]`; tenant portal car card shows the request; admin tenant page lists it.
5. Assignment links to the fleet: `assignCarAction` takes optional `carId` → atomically flips the car
   `available → assigned`; `returnCarAction` flips it back. Free-text vehicle stays as fallback.
6. `/programs/car` marketing page; home "Who we serve" mention.
7. Dealers: `partnerType` on partner users; enroll form choice; `/programs/dealers` page;
   `lib/car-offers.ts` (`pending | accepted | declined | received`), dealer portal "Car offers",
   admin `/admin/car-offers` with "Add to catalog".

## Security
Every action: `requireRole`. Dealer offers scoped to the session's partner id. Catalog writes admin-only.
Public pages read through `toPublicCar`. Uploads only via existing Blob uploader + `isBlobImageUrl`.

## Legal / ops notes (not automated)
- Donated vehicles >$500: the nonprofit must give the donor IRS Form 1098-C within 30 days. App only tracks.
- Purchase payments to dealers happen outside the app; the app records the agreed price.
