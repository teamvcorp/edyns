import type { Metadata } from 'next'
import NextImage from 'next/image'
import { requireRole } from '@/lib/dal'
import { listAllCarOffers, type CarOffer } from '@/lib/car-offers'
import { listPartners } from '@/lib/users'
import { formatCurrency } from '@/lib/format'
import { acceptCarOfferAction, declineCarOfferAction, markCarOfferReceivedAction } from '@/app/actions/car-offers'
import { Container } from '@/components/elements/container'
import { Card } from '@/components/elements/card'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Link } from '@/components/elements/link'
import { Breadcrumbs } from '@/components/elements/breadcrumbs'
import { Button, ButtonLink, SoftButton } from '@/components/elements/button'
import { inputClass } from '@/components/elements/input'

export const metadata: Metadata = { title: 'Dealer offers' }

function title(o: CarOffer) {
  return [o.year, o.make, o.model, o.trim].filter(Boolean).join(' ')
}

function OfferSummary({ o, dealer }: { o: CarOffer; dealer: string }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {o.photos.slice(0, 4).map((url) => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer">
            <NextImage
              src={url}
              alt={`${title(o)} photo`}
              width={120}
              height={80}
              className="h-20 w-30 rounded-lg object-cover"
            />
          </a>
        ))}
      </div>
      <p className="font-semibold text-olive-950 dark:text-white">{title(o)}</p>
      <p className="text-sm text-olive-600 dark:text-olive-500">
        {dealer} ·{' '}
        {o.kind === 'donate' ? 'Donation' : `Sale · asking ${formatCurrency((o.askingPriceCents ?? 0) / 100)}`}
        {[
          o.color,
          o.mileage !== undefined && o.mileage !== null ? `${o.mileage.toLocaleString()} mi` : null,
          o.vin ? `VIN ${o.vin}` : null,
        ]
          .filter(Boolean)
          .map((s) => ` · ${s}`)
          .join('')}
        {' · '}
        {o.createdAt.toLocaleDateString()}
      </p>
      {o.details && <p className="text-sm whitespace-pre-line text-olive-700 dark:text-olive-400">{o.details}</p>}
    </div>
  )
}

/**
 * Dealer offers workflow: pending → accept/decline → (accepted) mark received →
 * add to catalog. Only RECEIVED offers can become catalog cars — the program must
 * own a car before it is listed.
 */
export default async function AdminCarOffersPage() {
  await requireRole('admin', '/admin/login')
  const [offers, partners] = await Promise.all([listAllCarOffers(), listPartners()])
  const dealerName = new Map(partners.map((p) => [p.id, p.name]))
  const name = (o: CarOffer) => dealerName.get(o.partnerId) ?? 'Removed partner'

  const pending = offers.filter((o) => o.status === 'pending')
  const accepted = offers.filter((o) => o.status === 'accepted')
  const toCatalog = offers.filter((o) => o.status === 'received' && !o.carId)
  const closed = offers.filter(
    (o) => o.status === 'declined' || o.status === 'withdrawn' || (o.status === 'received' && o.carId),
  )

  return (
    <section className="py-16">
      <Container className="flex flex-col gap-10">
        <div className="flex flex-col gap-2">
          <Breadcrumbs
            className="mb-2"
            items={[
              { label: 'Admin dashboard', href: '/admin' },
              { label: 'Cars', href: '/admin/cars' },
              { label: 'Dealer offers' },
            ]}
          />
          <Eyebrow>Car program</Eyebrow>
          <Subheading className="text-3xl/9 sm:text-4xl/12">Dealer offers</Subheading>
          <Text className="max-w-2xl text-pretty">
            <p>
              Purchase payments to dealers happen outside the app — record the agreed price here. Donated vehicles
              valued over $500 need IRS Form 1098-C from the nonprofit within 30 days; the app only tracks the donation.
            </p>
          </Text>
        </div>

        <Card className="flex flex-col gap-6">
          <h3 className="text-lg font-semibold text-olive-950 dark:text-white">New offers ({pending.length})</h3>
          {pending.length === 0 && (
            <Text className="text-sm/6">
              <p>Nothing to review.</p>
            </Text>
          )}
          {pending.map((o) => (
            <div
              key={o.id}
              className="flex flex-col gap-3 border-t border-olive-950/5 pt-4 first:border-0 first:pt-0 dark:border-white/10"
            >
              <OfferSummary o={o} dealer={name(o)} />
              <div className="flex flex-wrap items-end gap-3">
                <form action={acceptCarOfferAction} className="flex flex-wrap items-end gap-3">
                  <input type="hidden" name="offerId" value={o.id} />
                  {o.kind === 'sell' && (
                    <label className="flex flex-col gap-1 text-xs font-medium text-olive-950 dark:text-white">
                      Agreed price (USD)
                      <input
                        name="agreedPrice"
                        type="number"
                        step="0.01"
                        defaultValue={o.askingPriceCents ? o.askingPriceCents / 100 : ''}
                        className={`${inputClass} w-36`}
                      />
                    </label>
                  )}
                  <label className="flex flex-col gap-1 text-xs font-medium text-olive-950 dark:text-white">
                    Note to dealer (optional)
                    <input name="note" maxLength={500} className={`${inputClass} w-64`} />
                  </label>
                  <Button type="submit">Accept</Button>
                </form>
                <form action={declineCarOfferAction} className="flex items-end gap-3">
                  <input type="hidden" name="offerId" value={o.id} />
                  <input name="note" maxLength={500} placeholder="Reason (optional)" className={`${inputClass} w-48`} />
                  <SoftButton type="submit">Decline</SoftButton>
                </form>
              </div>
            </div>
          ))}
        </Card>

        <Card className="flex flex-col gap-6">
          <h3 className="text-lg font-semibold text-olive-950 dark:text-white">
            Accepted — awaiting the car ({accepted.length})
          </h3>
          {accepted.length === 0 && (
            <Text className="text-sm/6">
              <p>None.</p>
            </Text>
          )}
          {accepted.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-end justify-between gap-3 border-t border-olive-950/5 pt-4 first:border-0 first:pt-0 dark:border-white/10"
            >
              <OfferSummary o={o} dealer={name(o)} />
              <form action={markCarOfferReceivedAction}>
                <input type="hidden" name="offerId" value={o.id} />
                <Button type="submit">Car received & titled to us</Button>
              </form>
            </div>
          ))}
        </Card>

        <Card className="flex flex-col gap-6">
          <h3 className="text-lg font-semibold text-olive-950 dark:text-white">
            Received — add to catalog ({toCatalog.length})
          </h3>
          {toCatalog.length === 0 && (
            <Text className="text-sm/6">
              <p>None.</p>
            </Text>
          )}
          {toCatalog.map((o) => (
            <div
              key={o.id}
              className="flex flex-wrap items-end justify-between gap-3 border-t border-olive-950/5 pt-4 first:border-0 first:pt-0 dark:border-white/10"
            >
              <OfferSummary o={o} dealer={name(o)} />
              <ButtonLink href={`/admin/cars/new?offer=${o.id}`}>Add to catalog</ButtonLink>
            </div>
          ))}
        </Card>

        {closed.length > 0 && (
          <Card className="flex flex-col gap-3">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">History ({closed.length})</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {closed.map((o) => (
                <li key={o.id} className="text-olive-700 dark:text-olive-400">
                  {title(o)} · {name(o)} · {o.status}
                  {o.carId && (
                    <>
                      {' · '}
                      <Link href={`/admin/cars/${o.carId}`}>catalog car</Link>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </Container>
    </section>
  )
}
