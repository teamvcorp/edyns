'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/elements/button'
import { Field } from '@/components/elements/field'
import { inputClass } from '@/components/elements/input'
import { ImageUploader } from '@/components/partners/image-uploader'
import { submitCarOfferAction, type CarOfferFormState } from '@/app/actions/car-offers'

const legendClass = 'mb-2 text-sm font-semibold text-olive-700 dark:text-olive-400'

/** Dealer offers a car to donate or sell. The server re-validates every field. */
export function CarOfferForm() {
  const [state, action, pending] = useActionState<CarOfferFormState, FormData>(submitCarOfferAction, undefined)
  const [photos, setPhotos] = useState<string[]>([])
  const [kind, setKind] = useState<string>(state?.values?.kind ?? 'donate')
  const v = (n: string) => state?.values?.[n] ?? ''
  const e = (n: string) => state?.errors?.[n]

  // Reset photos after a successful submit (the form itself remounts via key below).
  if (state?.ok && photos.length > 0) setPhotos([])

  return (
    <form key={state?.ok ? 'sent' : 'draft'} action={action} className="flex flex-col gap-6">
      <input type="hidden" name="photos" value={JSON.stringify(photos)} />

      <fieldset className="flex flex-col gap-3">
        <legend className={legendClass}>Offer type</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              { value: 'donate', label: 'Donate', hint: 'To our nonprofit partner, The Von Der Becke Academy Corp.' },
              { value: 'sell', label: 'Sell at a discount', hint: 'Tell us your asking price.' },
            ] as const
          ).map((k) => (
            <label
              key={k.value}
              className="flex cursor-pointer items-start gap-3 rounded-xl p-4 text-sm ring-1 ring-olive-950/10 has-checked:ring-2 has-checked:ring-olive-950 dark:ring-white/10 dark:has-checked:ring-white"
            >
              <input
                type="radio"
                name="kind"
                value={k.value}
                checked={kind === k.value}
                onChange={() => setKind(k.value)}
                className="mt-1"
              />
              <span className="flex flex-col">
                <span className="font-semibold text-olive-950 dark:text-white">{k.label}</span>
                <span className="text-olive-600 dark:text-olive-500">{k.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {e('kind') && <p className="text-xs text-red-600 dark:text-red-400">{e('kind')}</p>}
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className={legendClass}>Vehicle</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Year" name="year" type="number" error={e('year')} defaultValue={v('year')} />
          <Field label="Make" name="make" maxLength={60} error={e('make')} defaultValue={v('make')} />
          <Field label="Model" name="model" maxLength={60} error={e('model')} defaultValue={v('model')} />
          <Field label="Trim" name="trim" maxLength={60} required={false} defaultValue={v('trim')} />
          <Field label="Color" name="color" maxLength={40} required={false} defaultValue={v('color')} />
          <Field
            label="Mileage"
            name="mileage"
            type="number"
            required={false}
            error={e('mileage')}
            defaultValue={v('mileage')}
          />
        </div>
        <Field label="VIN" name="vin" maxLength={17} required={false} error={e('vin')} defaultValue={v('vin')} />
        {kind === 'sell' && (
          <Field
            label="Asking price (USD)"
            name="askingPrice"
            type="number"
            step="0.01"
            error={e('askingPrice')}
            defaultValue={v('askingPrice')}
          />
        )}
        <label className="flex flex-col gap-1.5 text-sm font-medium text-olive-950 dark:text-white">
          <span>
            Condition & history <span className="font-normal text-olive-500">(optional)</span>
          </span>
          <textarea
            name="details"
            rows={4}
            maxLength={2000}
            defaultValue={v('details')}
            placeholder="Condition, service history, title status, anything we should know."
            className={inputClass}
          />
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className={legendClass}>Photos</legend>
        <ImageUploader label="Car photos" multiple value={photos} onChange={setPhotos} pathPrefix="car-offers" />
        {e('photos') && <p className="text-xs text-red-600 dark:text-red-400">{e('photos')}</p>}
      </fieldset>

      {state?.message && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.message}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="text-sm text-olive-700 dark:text-olive-300">
          {state.ok}
        </p>
      )}

      <Button type="submit" size="lg" disabled={pending} className="w-fit disabled:opacity-60">
        {pending ? 'Sending…' : 'Send offer'}
      </Button>
    </form>
  )
}
