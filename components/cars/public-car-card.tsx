import Image from 'next/image'
import Link from 'next/link'
import { Card } from '@/components/elements/card'
import { FUEL_LABELS } from '@/lib/car-options'
import { carTierLabel } from '@/lib/car-tiers'
import type { PublicCar } from '@/lib/cars'

/** Builds "2019 Honda Civic LX" without importing server-only lib/cars at runtime. */
export function publicCarTitle(car: Pick<PublicCar, 'year' | 'make' | 'model' | 'trim'>): string {
  return [car.year, car.make, car.model, car.trim].filter(Boolean).join(' ')
}

/**
 * "Car tier 2 · 42,000 mi · 5 seats · Automatic · Hybrid". The tier NUMBER is the
 * only tier info public pages show — never the car's value or the dollar bands.
 */
export function carSpecs(car: PublicCar): string {
  return [
    car.tier !== undefined && car.tier !== null ? carTierLabel(car.tier) : null,
    car.mileage !== undefined && car.mileage !== null ? `${car.mileage.toLocaleString()} mi` : null,
    car.seats ? `${car.seats} seats` : null,
    car.transmission ? car.transmission[0].toUpperCase() + car.transmission.slice(1) : null,
    car.fuel ? FUEL_LABELS[car.fuel] : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Public catalog card. Takes a PublicCar (toPublicCar) — never VIN/plate. */
export function PublicCarCard({ car }: { car: PublicCar }) {
  const title = publicCarTitle(car)
  return (
    <Link href={`/cars/${car.id}`} className="group">
      <Card className="flex h-full flex-col gap-4 p-0 ring-1 transition group-hover:ring-olive-950/20 dark:group-hover:ring-white/20">
        <div className="relative aspect-video w-full overflow-hidden rounded-t-2xl bg-olive-950/5 dark:bg-white/5">
          {car.thumbnailUrl ? (
            <Image
              src={car.thumbnailUrl}
              alt={title}
              fill
              sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"
              className="object-cover"
            />
          ) : (
            <div className="flex size-full items-center justify-center text-sm text-olive-500">No photo</div>
          )}
          {car.fuel === 'electric' || car.fuel === 'hybrid' ? (
            <div className="absolute left-3 top-3 rounded-full bg-olive-950/80 px-2.5 py-0.5 text-xs font-semibold text-white">
              {FUEL_LABELS[car.fuel]}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-1 p-6 pt-2">
          <h3 className="font-medium text-olive-950 dark:text-white">{title}</h3>
          <p className="text-sm text-olive-600 dark:text-olive-500">
            {[car.color, carSpecs(car)].filter(Boolean).join(' · ')}
          </p>
        </div>
      </Card>
    </Link>
  )
}
