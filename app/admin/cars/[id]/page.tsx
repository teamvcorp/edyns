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

export const metadata: Metadata = { title: 'Edit car' }

export default async function AdminCarPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole('admin', '/admin/login')
  const { id } = await params
  const car = await getCar(id)
  if (!car) notFound()
  const title = carTitle(car)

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
        <Card className="p-8 sm:p-10">
          <CarEditForm car={car} />
        </Card>
      </Container>
    </section>
  )
}
