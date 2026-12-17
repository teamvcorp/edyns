import type { Metadata } from 'next'
import NextImage from 'next/image'
import { requireRole } from '@/lib/dal'
import { listAllCars, carTitle, type Car } from '@/lib/cars'
import { CAR_STATUS_LABELS } from '@/lib/car-options'
import { carTierLabel } from '@/lib/car-tiers'
import { listPendingCarRequests } from '@/lib/car-requests'
import { countPendingCarOffers } from '@/lib/car-offers'
import { getTenantById } from '@/lib/tenants'
import { declineCarRequestAction } from '@/app/actions/cars'
import { Container } from '@/components/elements/container'
import { Card } from '@/components/elements/card'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Link } from '@/components/elements/link'
import { Breadcrumbs } from '@/components/elements/breadcrumbs'
import { ButtonLink, SoftButton, SoftButtonLink } from '@/components/elements/button'

export const metadata: Metadata = { title: 'Cars' }

const STATUS_ORDER: Car['status'][] = ['available', 'assigned', 'draft', 'retired']

/** Admin fleet: pending tenant requests, then every car grouped by status. */
export default async function AdminCarsPage() {
  await requireRole('admin', '/admin/login')
  const [cars, requests, pendingOffers] = await Promise.all([
    listAllCars(),
    listPendingCarRequests(),
    countPendingCarOffers(),
  ])
  const carById = new Map(cars.map((c) => [c.id, c]))
  // Few pending requests at a time — one lookup each is fine.
  const tenants = await Promise.all(requests.map((r) => getTenantById(r.tenantId)))

  return (
    <section className="py-16">
      <Container className="flex flex-col gap-10">
        <div className="flex flex-col gap-2">
          <Breadcrumbs className="mb-2" items={[{ label: 'Admin dashboard', href: '/admin' }, { label: 'Cars' }]} />
          <Eyebrow>Car program</Eyebrow>
          <Subheading className="text-3xl/9 sm:text-4xl/12">Cars</Subheading>
          <Text className="max-w-2xl text-pretty">
            <p>
              Cars the program owns. Only <strong>available</strong> cars appear on the public Browse cars page. Assign
              a car from the tenant’s page (Car program section); returning it puts it back on the catalog.
            </p>
          </Text>
          <div className="mt-2 flex flex-wrap gap-3">
            <ButtonLink href="/admin/cars/new">Add car</ButtonLink>
            <SoftButtonLink href="/admin/car-offers">
              Dealer offers{pendingOffers > 0 ? ` (${pendingOffers} new)` : ''}
            </SoftButtonLink>
          </div>
        </div>

        <Card className="flex flex-col gap-4">
          <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Car requests ({requests.length})</h3>
          {requests.length === 0 ? (
            <Text className="text-sm/6">
              <p>No pending requests.</p>
            </Text>
          ) : (
            <ul className="flex flex-col divide-y divide-olive-950/5 dark:divide-white/10">
              {requests.map((r, i) => {
                const car = carById.get(r.carId)
                const tenant = tenants[i]
                return (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <span className="text-olive-950 dark:text-white">
                      {tenant ? <Link href={`/admin/tenants/${tenant.id}#car`}>{tenant.name}</Link> : 'Removed tenant'}{' '}
                      wants{' '}
                      {car ? <Link href={`/admin/cars/${car.id}`}>{carTitle(car)}</Link> : 'a car no longer listed'}
                      {car && car.status !== 'available' && (
                        <span className="text-amber-700 dark:text-amber-400"> (now {car.status})</span>
                      )}
                      <span className="text-olive-600 dark:text-olive-500"> · {r.createdAt.toLocaleDateString()}</span>
                    </span>
                    <form action={declineCarRequestAction}>
                      <input type="hidden" name="requestId" value={r.id} />
                      <SoftButton type="submit">Decline</SoftButton>
                    </form>
                  </li>
                )
              })}
            </ul>
          )}
          <Text className="text-xs/5">
            <p>To fulfil a request, open the tenant and assign that car — the request closes automatically.</p>
          </Text>
        </Card>

        {cars.length === 0 ? (
          <Card>
            <Text className="text-sm/6">
              <p>No cars yet. Add one once the program owns it.</p>
            </Text>
          </Card>
        ) : (
          STATUS_ORDER.map((status) => {
            const group = cars.filter((c) => c.status === status)
            if (group.length === 0) return null
            return (
              <div key={status} className="flex flex-col gap-4">
                <h3 className="text-lg font-semibold text-olive-950 dark:text-white">
                  {CAR_STATUS_LABELS[status]} ({group.length})
                </h3>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {group.map((c) => (
                    <Card key={c.id} className="flex flex-col gap-3 p-4">
                      {c.thumbnailUrl ? (
                        <NextImage
                          src={c.thumbnailUrl}
                          alt={carTitle(c)}
                          width={400}
                          height={250}
                          className="aspect-video w-full rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex aspect-video items-center justify-center rounded-xl bg-olive-950/5 text-sm text-olive-600 dark:bg-white/5">
                          No photo
                        </div>
                      )}
                      <Link href={`/admin/cars/${c.id}`} className="font-semibold text-olive-950 dark:text-white">
                        {carTitle(c)}
                      </Link>
                      <p className="text-xs text-olive-600 dark:text-olive-500">
                        {[
                          carTierLabel(c.tier),
                          c.seats ? `${c.seats} seats` : null,
                          c.color,
                          c.mileage !== undefined ? `${c.mileage.toLocaleString()} mi` : null,
                          c.plate ? `plate ${c.plate}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </Card>
                  ))}
                </div>
              </div>
            )
          })
        )}
      </Container>
    </section>
  )
}
