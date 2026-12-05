import type { Metadata } from 'next'
import { requireRole } from '@/lib/dal'
import { getCarOffer } from '@/lib/car-offers'
import { Container } from '@/components/elements/container'
import { Card } from '@/components/elements/card'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Breadcrumbs } from '@/components/elements/breadcrumbs'
import { CarEditForm, type CarPrefill } from '@/components/admin/car-edit-form'

export const metadata: Metadata = { title: 'Add car' }

/**
 * Add a car the program now owns. `?offer=<id>` prefills from a RECEIVED dealer
 * offer (lib/car-offers.ts) — only received offers prefill, so a car can't be
 * listed from an offer the program doesn't own yet.
 */
export default async function AdminNewCarPage({ searchParams }: { searchParams: Promise<{ offer?: string }> }) {
  await requireRole('admin', '/admin/login')
  const { offer: offerId } = await searchParams
  const offer = offerId ? await getCarOffer(offerId) : null

  let prefill: CarPrefill | undefined
  if (offer && offer.status === 'received' && !offer.carId) {
    prefill = {
      offerId: offer.id,
      year: offer.year,
      make: offer.make,
      model: offer.model,
      trim: offer.trim,
      color: offer.color,
      mileage: offer.mileage,
      vin: offer.vin,
      thumbnailUrl: offer.photos[0],
      galleryUrls: offer.photos.slice(1),
      sourceKind: offer.kind === 'donate' ? 'donated' : 'purchased',
      sourcePrice: offer.agreedPriceCents !== undefined ? offer.agreedPriceCents / 100 : undefined,
    }
  }

  return (
    <section className="py-16">
      <Container className="flex max-w-3xl flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Breadcrumbs
            className="mb-2"
            items={[
              { label: 'Admin dashboard', href: '/admin' },
              { label: 'Cars', href: '/admin/cars' },
              { label: 'Add car' },
            ]}
          />
          <Eyebrow>Car program</Eyebrow>
          <Subheading className="text-3xl/9 sm:text-4xl/12">Add a car</Subheading>
          <Text className="text-pretty">
            <p>
              Only add cars the program already owns. Save as <strong>draft</strong> while you prepare photos, then set
              it to <strong>available</strong> to list it on Browse cars.
              {prefill && ' Details below come from the dealer’s offer — check them against the car.'}
            </p>
          </Text>
        </div>
        <Card className="p-8 sm:p-10">
          <CarEditForm prefill={prefill} />
        </Card>
      </Container>
    </section>
  )
}
