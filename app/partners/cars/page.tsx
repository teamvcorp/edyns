import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/dal'
import { findPartnerById } from '@/lib/users'
import { listCarOffersByPartner, type CarOffer, type CarOfferStatus } from '@/lib/car-offers'
import { formatCurrency } from '@/lib/format'
import { withdrawCarOfferAction } from '@/app/actions/car-offers'
import { PortalShell } from '@/components/site/portal-shell'
import { Card } from '@/components/elements/card'
import { Text } from '@/components/elements/text'
import { SoftButton } from '@/components/elements/button'
import { CarOfferForm } from '@/components/partners/car-offer-form'

export const metadata: Metadata = { title: 'Car offers' }

const statusCopy: Record<CarOfferStatus, string> = {
  pending: 'Under review',
  accepted: 'Accepted — we’ll arrange pickup and title transfer',
  declined: 'Declined',
  received: 'Received — thank you!',
  withdrawn: 'Withdrawn',
}

function offerTitle(o: CarOffer) {
  return [o.year, o.make, o.model, o.trim].filter(Boolean).join(' ')
}

/** Dealer partners: offer cars to donate / sell, and track each offer. */
export default async function PartnerCarsPage() {
  const session = await requireRole('partner', '/partners/login')
  // partnerType comes from the DB, not the cookie. Property partners don't see this page.
  const partner = await findPartnerById(session.sub)
  if (!partner || partner.partnerType !== 'dealer') redirect('/partners')
  const offers = await listCarOffersByPartner(partner.id)

  return (
    <PortalShell
      eyebrow="Dealer partner"
      title="Car offers"
      breadcrumbs={[{ label: 'Partner portal', href: '/partners' }, { label: 'Car offers' }]}
    >
      <Card className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Offer a car</h3>
        <Text className="text-sm/6">
          <p>
            Donate a car to our nonprofit partner or sell it to the program at a discount. We review every offer; once
            we accept, we arrange pickup and the title transfer. Cars go to Car Program members who need reliable
            transport to work.
          </p>
        </Text>
        <CarOfferForm />
      </Card>

      <Card className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Your offers ({offers.length})</h3>
        {offers.length === 0 ? (
          <Text className="text-sm/6">
            <p>No offers yet.</p>
          </Text>
        ) : (
          <ul className="flex flex-col divide-y divide-olive-950/5 dark:divide-white/10">
            {offers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div className="flex flex-col gap-1">
                  <span className="font-medium text-olive-950 dark:text-white">{offerTitle(o)}</span>
                  <span className="text-olive-600 dark:text-olive-500">
                    {o.kind === 'donate'
                      ? 'Donation'
                      : `Sale · asking ${formatCurrency((o.askingPriceCents ?? 0) / 100)}`}
                    {o.agreedPriceCents !== undefined &&
                      o.agreedPriceCents !== null &&
                      ` · agreed ${formatCurrency(o.agreedPriceCents / 100)}`}
                    {' · '}
                    {o.createdAt.toLocaleDateString()}
                  </span>
                  <span className="text-olive-700 dark:text-olive-300">{statusCopy[o.status]}</span>
                  {o.adminNote && (
                    <span className="text-olive-600 dark:text-olive-500">Note from our team: {o.adminNote}</span>
                  )}
                </div>
                {o.status === 'pending' && (
                  <form action={withdrawCarOfferAction}>
                    <input type="hidden" name="offerId" value={o.id} />
                    <SoftButton type="submit">Withdraw</SoftButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </PortalShell>
  )
}
