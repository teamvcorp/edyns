import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireRole } from '@/lib/dal'
import { getCar, carTitle } from '@/lib/cars'
import { Container } from '@/components/elements/container'
import { Card } from '@/components/elements/card'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Link } from '@/components/elements/link'
import { Breadcrumbs } from '@/components/elements/breadcrumbs'
import { CarEditForm } from '@/components/admin/car-edit-form'
import { CarValuationForm } from '@/components/admin/car-valuation-form'
import { carTierLabel, CAR_TIERS } from '@/lib/car-tiers'
import { isValuationFresh, tierRangeText } from '@/lib/tier-rules'
import { VALUATION_MAX_AGE_DAYS } from '@/lib/programs'
import { formatCents } from '@/lib/format'

export const metadata: Metadata = { title: 'Edit car' }

// Clock reads live outside the component (React purity lint); they only feed display/defaults.
function todayDateInput(): string {
  return new Date().toISOString().slice(0, 10)
}
function freshNow(valuedAt: Date | undefined): boolean {
  return isValuationFresh(valuedAt, new Date())
}

/** Valuation dates are stored at UTC midnight — show them as that calendar date. */
const dateText = (d: Date) => new Date(d).toLocaleDateString('en-US', { timeZone: 'UTC' })

export default async function AdminCarPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('admin', '/admin/login')
  const { id } = await params
  const car = await getCar(id)
  if (!car) notFound()
  const title = carTitle(car)
  const fresh = freshNow(car.lastValuedAt)

  return (
    <section className="py-16">
      <Container className="flex max-w-3xl flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Breadcrumbs
            className="mb-2"
            items={[
              { label: 'Admin dashboard', href: '/admin' },
              { label: 'Cars', href: '/admin/cars' },
              { label: title },
            ]}
          />
          <Eyebrow>Car program</Eyebrow>
          <Subheading className="text-3xl/9 sm:text-4xl/12">{title}</Subheading>
          {car.status === 'available' && (
            <Text>
              <p>
                Listed publicly: <Link href={`/cars/${car.id}`}>view on Browse cars</Link>.
              </p>
            </Text>
          )}
        </div>

        {/* ADMIN-ONLY: program value + valuations never reach public pages (toPublicCar). */}
        <Card id="valuation" className="flex flex-col gap-4 p-8 sm:p-10">
          <h2 className="text-lg font-semibold text-olive-950 dark:text-white">Valuation &amp; tier</h2>
          <dl className="grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-olive-600 dark:text-olive-500">Tier</dt>
              <dd className="text-olive-950 dark:text-white">
                {carTierLabel(car.tier)}
                {car.tier !== undefined
                  ? ` (${tierRangeText('car', car.tier)}) · typically ${CAR_TIERS[car.tier].typical.toLowerCase()}`
                  : ''}
              </dd>
            </div>
            <div>
              <dt className="text-olive-600 dark:text-olive-500">Program value (latest valuation)</dt>
              <dd className="text-olive-950 dark:text-white">{formatCents(car.programValueCents)}</dd>
            </div>
            <div>
              <dt className="text-olive-600 dark:text-olive-500">Last valued</dt>
              <dd className={fresh ? 'text-olive-950 dark:text-white' : 'text-amber-700 dark:text-amber-400'}>
                {car.lastValuedAt ? dateText(car.lastValuedAt) : 'Never'}
                {fresh ? '' : ` — needs a new valuation before assignment (max ${VALUATION_MAX_AGE_DAYS} days)`}
              </dd>
            </div>
            {car.source?.priceCents !== undefined && (
              <div>
                <dt className="text-olive-600 dark:text-olive-500">Purchase cost</dt>
                <dd className="text-olive-950 dark:text-white">{formatCents(car.source.priceCents)}</dd>
              </div>
            )}
          </dl>
          <p className="text-xs text-olive-600 dark:text-olive-500">
            Take a third-party valuation at every assignment. The newest valuation sets the program value and tier
            (by value only — never by make or model). A tenant’s payment never changes with the car’s value, and
            program values are never used for donor receipts.
          </p>
          <CarValuationForm carId={car.id} currentTier={car.tier} today={todayDateInput()} />
          {car.valuations.length > 0 && (
            <div className="flex flex-col gap-1 border-t border-olive-950/10 pt-4 dark:border-white/10">
              <h3 className="text-sm font-semibold text-olive-950 dark:text-white">History</h3>
              <ul className="text-sm text-olive-700 dark:text-olive-300">
                {car.valuations.map((v) => (
                  <li key={v.id}>
                    {dateText(v.valuedAt)} — {formatCents(v.valueCents)} ({carTierLabel(v.tier)}) · {v.provider} ·
                    entered by {v.enteredBy}
                    {v.hasReport && (
                      <>
                        {' · '}
                        <a
                          href={`/admin/cars/${car.id}/valuations/${v.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                        >
                          report
                        </a>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card className="p-8 sm:p-10">
          <CarEditForm car={car} />
        </Card>
      </Container>
    </section>
  )
}
