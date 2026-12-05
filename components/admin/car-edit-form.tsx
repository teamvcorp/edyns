'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/elements/button'
import { Field, SelectField } from '@/components/elements/field'
import { inputClass } from '@/components/elements/input'
import { ImageUploader } from '@/components/partners/image-uploader'
import { createCarAction, updateCarAction, type CarEditState } from '@/app/actions/cars'
import { CAR_STATUS_LABELS, FUELS, FUEL_LABELS, TRANSMISSIONS } from '@/lib/car-options'
import type { Car } from '@/lib/cars'

const legendClass = 'mb-2 text-sm font-semibold text-olive-700 dark:text-olive-400'

/** Prefill for a new car converted from a dealer offer (lib/car-offers.ts). */
export type CarPrefill = Partial<
  Pick<
    Car,
    'year' | 'make' | 'model' | 'trim' | 'color' | 'mileage' | 'vin' | 'description' | 'galleryUrls' | 'thumbnailUrl'
  >
> & {
  offerId?: string
  sourceKind?: 'donated' | 'purchased'
  sourcePrice?: number
}

/**
 * One form for adding and editing a fleet car (`car` given → edit). The server
 * (lib/car-input.ts) re-validates everything; `assigned` can't be chosen here —
 * it's set only by assigning/returning the car on the tenant page.
 */
export function CarEditForm({ car, prefill }: { car?: Car; prefill?: CarPrefill }) {
  const isCreate = !car
  const [state, action, pending] = useActionState<CarEditState, FormData>(
    isCreate ? createCarAction : updateCarAction,
    undefined,
  )
  const init = car ?? prefill
  const [thumbnail, setThumbnail] = useState<string[]>(init?.thumbnailUrl ? [init.thumbnailUrl] : [])
  const [gallery, setGallery] = useState<string[]>(init?.galleryUrls ?? [])
  const v = (name: string, fallback?: string | number) => state?.values?.[name] ?? (fallback ?? '').toString()
  const e = (name: string) => state?.errors?.[name]
  const assigned = car?.status === 'assigned'

  return (
    <form action={action} className="flex flex-col gap-8">
      {car && <input type="hidden" name="id" value={car.id} />}
      {prefill?.offerId && <input type="hidden" name="offerId" value={prefill.offerId} />}
      <input type="hidden" name="thumbnailUrl" value={thumbnail[0] ?? ''} />
      <input type="hidden" name="galleryUrls" value={JSON.stringify(gallery)} />

      <fieldset className="flex flex-col gap-4">
        <legend className={legendClass}>Listing</legend>
        {assigned ? (
          <p className="text-sm text-olive-700 dark:text-olive-400">
            Assigned to a tenant — it returns to the catalog when marked returned on the tenant page.
          </p>
        ) : (
          <SelectField
            label="Status"
            name="status"
            error={e('status')}
            defaultValue={v('status', car?.status ?? 'draft')}
            options={(['draft', 'available', 'retired'] as const).map((s) => ({
              value: s,
              label: CAR_STATUS_LABELS[s],
            }))}
          />
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className={legendClass}>Vehicle</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Year" name="year" type="number" error={e('year')} defaultValue={v('year', init?.year)} />
          <Field label="Make" name="make" maxLength={60} error={e('make')} defaultValue={v('make', init?.make)} />
          <Field label="Model" name="model" maxLength={60} error={e('model')} defaultValue={v('model', init?.model)} />
          <Field label="Trim" name="trim" maxLength={60} required={false} defaultValue={v('trim', init?.trim)} />
          <Field label="Color" name="color" maxLength={40} required={false} defaultValue={v('color', init?.color)} />
          <Field
            label="Mileage"
            name="mileage"
            type="number"
            required={false}
            error={e('mileage')}
            defaultValue={v('mileage', init?.mileage)}
          />
          <Field
            label="Seats"
            name="seats"
            type="number"
            required={false}
            error={e('seats')}
            defaultValue={v('seats', car?.seats)}
          />
          <SelectField
            label="Transmission"
            name="transmission"
            defaultValue={v('transmission', car?.transmission)}
            options={[
              { value: '', label: '—' },
              ...TRANSMISSIONS.map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) })),
            ]}
          />
          <SelectField
            label="Fuel"
            name="fuel"
            defaultValue={v('fuel', car?.fuel)}
            options={[{ value: '', label: '—' }, ...FUELS.map((f) => ({ value: f, label: FUEL_LABELS[f] }))]}
          />
        </div>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-olive-950 dark:text-white">
          <span>
            Public description <span className="font-normal text-olive-500">(optional)</span>
          </span>
          <textarea
            name="description"
            rows={4}
            maxLength={2000}
            defaultValue={v('description', init?.description)}
            className={inputClass}
          />
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className={legendClass}>Admin only — never shown publicly</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="VIN" name="vin" maxLength={32} required={false} defaultValue={v('vin', init?.vin)} />
          <Field label="Plate" name="plate" maxLength={16} required={false} defaultValue={v('plate', car?.plate)} />
          <SelectField
            label="Acquired by"
            name="sourceKind"
            error={e('sourceKind')}
            defaultValue={v('sourceKind', car?.source?.kind ?? prefill?.sourceKind)}
            options={[
              { value: '', label: '—' },
              { value: 'donated', label: 'Donated' },
              { value: 'purchased', label: 'Purchased' },
              { value: 'other', label: 'Other' },
            ]}
          />
          <Field
            label="Purchase price (USD)"
            name="sourcePrice"
            type="number"
            step="0.01"
            required={false}
            error={e('sourcePrice')}
            defaultValue={v(
              'sourcePrice',
              car?.source?.priceCents !== undefined ? car.source.priceCents / 100 : prefill?.sourcePrice,
            )}
          />
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className={legendClass}>Photos</legend>
        <ImageUploader label="Main photo" value={thumbnail} onChange={setThumbnail} pathPrefix="cars" />
        {e('thumbnailUrl') && (
          <p role="alert" className="text-xs text-red-600 dark:text-red-400">
            {e('thumbnailUrl')}
          </p>
        )}
        <ImageUploader label="More photos" multiple value={gallery} onChange={setGallery} pathPrefix="cars" />
      </fieldset>

      {state?.message && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.message}
        </p>
      )}
      {state?.ok && <p className="text-sm text-olive-700 dark:text-olive-300">Saved.</p>}

      <Button type="submit" size="lg" disabled={pending} className="w-fit disabled:opacity-60">
        {pending ? 'Saving…' : isCreate ? 'Add car' : 'Save changes'}
      </Button>
    </form>
  )
}
