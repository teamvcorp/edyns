import type { Metadata } from 'next'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { getCar, toPublicCar, type PublicCar } from '@/lib/cars'
import { getSession } from '@/lib/session'
import { getTenantByUserId } from '@/lib/tenants'
import { getActiveCar } from '@/lib/car-assignments'
import { getPendingCarRequest } from '@/lib/car-requests'
import { PROGRAMS, programOf, CAR_TRUST_MONTHS } from '@/lib/programs'
import { Container } from '@/components/elements/container'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Card } from '@/components/elements/card'
import { Link } from '@/components/elements/link'
import { ButtonLink } from '@/components/elements/button'
import { RequestCarButton } from '@/components/cars/request-car-button'
import { publicCarTitle, carSpecs } from '@/components/cars/public-car-card'
import { FUEL_LABELS } from '@/lib/car-options'

export const metadata: Metadata = { title: 'Program car' }

/**
 * Who sees what in the request panel — every branch is re-checked by
 * requestCarAction on the server; this only picks the right message.
 */
async function RequestPanel({ carId }: { carId: string }) {
  const session = await getSession()
  if (session?.role !== 'tenant') {
    return (
      <div className="flex flex-col gap-3">
        <Text className="text-sm/6">
          <p>
            Car Program members can request this car. Join the Car Program (or add a car to your housing program) to get
            started.
          </p>
        </Text>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href="/tenants/enroll?program=car_only">Join the Car Program</ButtonLink>
          <ButtonLink href="/tenants/login" color="light">
            Tenant sign in
          </ButtonLink>
        </div>
      </div>
    )
  }

  const tenant = await getTenantByUserId(session.sub)
  if (!tenant) {
    return (
      <Text className="text-sm/6">
        <p>Complete your tenant application to request a car.</p>
      </Text>
    )
  }
  if (PROGRAMS[programOf(tenant)].carRate === 0) {
    return (
      <Text className="text-sm/6">
        <p>
          Your program doesn’t include a car. You can ask to switch to a program with the car from your{' '}
          <Link href="/tenants#program-change">tenant portal</Link>.
        </p>
      </Text>
    )
  }
  if (tenant.status !== 'approved') {
    return (
      <Text className="text-sm/6">
        <p>Your application is {tenant.status}. Once approved, you can request a car.</p>
      </Text>
    )
  }
  if (await getActiveCar(tenant.id)) {
    return (
      <Text className="text-sm/6">
        <p>
          You already have a program car — see it in your <Link href="/tenants#car">tenant portal</Link>.
        </p>
      </Text>
    )
  }
  const pending = await getPendingCarRequest(tenant.id)
  if (pending) {
    return (
      <Text className="text-sm/6">
        <p>
          {pending.carId === carId ? 'You’ve requested this car.' : 'You already have a request for another car.'} You
          can withdraw it from your <Link href="/tenants#car">tenant portal</Link>.
        </p>
      </Text>
    )
  }
  return <RequestCarButton carId={carId} />
}

function Spec({ label, value }: { label: string; value?: string | number | null }) {
  if (value === undefined || value === null || value === '') return null
  return (
    <div>
      <dt className="text-sm text-olive-600 dark:text-olive-500">{label}</dt>
      <dd className="text-olive-950 dark:text-white">{value}</dd>
    </div>
  )
}

export default async function CarDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const raw = await getCar(id)
  // Only available cars are public; assigned/draft/retired cars 404 here.
  if (!raw || raw.status !== 'available') notFound()
  const car: PublicCar = toPublicCar(raw)
  const title = publicCarTitle(car)
  const photos = [car.thumbnailUrl, ...car.galleryUrls].filter((u): u is string => Boolean(u))

  return (
    <section className="py-16">
      <Container className="flex flex-col gap-10">
        <div className="flex flex-col gap-2">
          <Link href="/cars">← Back to all cars</Link>
          <Eyebrow>Program car</Eyebrow>
          <Subheading>{title}</Subheading>
          <p className="text-sm text-olive-600 dark:text-olive-500">
            {[car.color, carSpecs(car)].filter(Boolean).join(' · ')}
          </p>
        </div>

        {photos.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((url, i) => (
              <div
                key={url}
                className="relative aspect-video overflow-hidden rounded-xl bg-olive-950/5 dark:bg-white/5"
              >
                <Image
                  src={url}
                  alt={i === 0 ? title : `${title}, photo ${i + 1}`}
                  fill
                  preload={i === 0}
                  sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Card className="flex flex-col gap-6">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <Spec label="Year" value={car.year} />
                <Spec label="Mileage" value={car.mileage !== undefined ? `${car.mileage.toLocaleString()} mi` : null} />
                <Spec label="Seats" value={car.seats} />
                <Spec
                  label="Transmission"
                  value={car.transmission ? car.transmission[0].toUpperCase() + car.transmission.slice(1) : null}
                />
                <Spec label="Fuel" value={car.fuel ? FUEL_LABELS[car.fuel] : null} />
                <Spec label="Color" value={car.color} />
              </dl>
              {car.description && (
                <Text className="text-sm/6 whitespace-pre-line">
                  <p>{car.description}</p>
                </Text>
              )}
            </Card>
          </div>

          <Card className="flex h-fit flex-col gap-4">
            <div>
              <p className="text-sm text-olive-600 dark:text-olive-500">Car Program</p>
              <p className="font-display text-3xl text-olive-950 dark:text-white">10% of pay</p>
              <p className="text-sm text-olive-600 dark:text-olive-500">
                Insurance included · provided after {CAR_TRUST_MONTHS} months of payments ·{' '}
                <Link href="/programs/car">how it works</Link>
              </p>
            </div>
            <RequestPanel carId={car.id} />
          </Card>
        </div>
      </Container>
    </section>
  )
}
