import type { Metadata } from 'next'
import { listAvailableCars, toPublicCar } from '@/lib/cars'
import { CAR_TRUST_MONTHS } from '@/lib/programs'
import { Container } from '@/components/elements/container'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Heading } from '@/components/elements/heading'
import { Text } from '@/components/elements/text'
import { Card } from '@/components/elements/card'
import { Link } from '@/components/elements/link'
import { PlainButtonLink } from '@/components/elements/button'
import { ArrowNarrowRightIcon } from '@/components/icons/arrow-narrow-right-icon'
import { PublicCarCard } from '@/components/cars/public-car-card'

export const metadata: Metadata = {
  title: 'Browse cars',
  description:
    'Cars available through the edynsgate Car Program — pay 10% of your pay and, after a short trust period, drive a program car with insurance included.',
}

// Always reflect the current available fleet.
export const dynamic = 'force-dynamic'

export default async function CarsPage() {
  // Public page: map through toPublicCar so VIN / plate / acquisition data never render.
  const cars = (await listAvailableCars()).map(toPublicCar)

  return (
    <section className="py-16 sm:py-20">
      <Container className="flex flex-col gap-12">
        <div className="flex max-w-2xl flex-col gap-4">
          <Eyebrow>Car program</Eyebrow>
          <Heading>Browse program cars.</Heading>
          <Text size="lg" className="text-pretty">
            <p>
              Every car here is owned by the program. Car Program members pay 10% of their pay; after {CAR_TRUST_MONTHS}{' '}
              months of payments we provide a car and pay its insurance. Members can request the car they’d like.
            </p>
          </Text>
          <div className="flex flex-wrap gap-4">
            <PlainButtonLink href="/programs/car">
              How the Car Program works <ArrowNarrowRightIcon />
            </PlainButtonLink>
            <PlainButtonLink href="/programs/dealers">
              Dealers: partner with us <ArrowNarrowRightIcon />
            </PlainButtonLink>
          </div>
        </div>

        {cars.length === 0 ? (
          <Card>
            <Text className="text-sm/6">
              <p>
                No cars are available right now — new cars are added as they join the program. You can still{' '}
                <Link href="/tenants/enroll?program=car_only">join the Car Program</Link> and start your trust period.
              </p>
            </Text>
          </Card>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {cars.map((car) => (
              <PublicCarCard key={car.id} car={car} />
            ))}
          </div>
        )}
      </Container>
    </section>
  )
}
