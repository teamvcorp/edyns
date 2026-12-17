'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/elements/button'
import { inputClass } from '@/components/elements/input'
import { recordCarValuationAction, type CarValuationState } from '@/app/actions/cars'
import { carTierForValue, parseDollarsToCents, tierRangeText } from '@/lib/tier-rules'
import { carTierLabel } from '@/lib/car-tiers'

const labelClass = 'flex flex-col gap-1.5 text-sm font-medium text-olive-950 dark:text-white'

/**
 * Record a third-party valuation (ADMIN-ONLY). Shows a live tier PREVIEW; the
 * server re-derives the tier and decides (app/actions/cars.ts).
 */
export function CarValuationForm({
  carId,
  currentTier,
  today,
}: {
  carId: string
  currentTier?: number
  today: string
}) {
  const [state, action, pending] = useActionState<CarValuationState, FormData>(recordCarValuationAction, undefined)
  const [value, setValue] = useState('')
  const cents = parseDollarsToCents(value)
  const tier = typeof cents === 'number' && cents > 0 ? carTierForValue(cents) : null
  const preview =
    cents === null || cents === 0
      ? null
      : cents === 'invalid'
        ? 'Enter a dollar amount.'
        : tier === null
          ? 'That amount looks too large — check it.'
          : `${currentTier !== undefined && currentTier !== tier ? `${carTierLabel(currentTier)} → ` : ''}${carTierLabel(tier)} (${tierRangeText('car', tier)})`

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="carId" value={carId} />
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={labelClass}>
          Provider
          <input name="provider" required maxLength={100} placeholder="e.g. Kelley Blue Book" className={inputClass} />
        </label>
        <label className={labelClass}>
          Valuation date
          <input name="valuedAt" type="date" required max={today} defaultValue={today} className={inputClass} />
        </label>
        <label className={labelClass}>
          Value (USD)
          <input
            name="value"
            required
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      {preview && (
        <p className="text-sm text-olive-700 dark:text-olive-300" aria-live="polite">
          {preview}
        </p>
      )}
      <label className={labelClass}>
        <span>
          Report (optional){' '}
          <span className="font-normal text-olive-500">— PDF or image, up to 4 MB, stored encrypted</span>
        </span>
        <input name="report" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="text-sm" />
      </label>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="text-sm text-olive-700 dark:text-olive-300">
          {state.ok}
        </p>
      )}
      <Button type="submit" disabled={pending} className="w-fit disabled:opacity-60">
        {pending ? 'Saving…' : 'Record valuation'}
      </Button>
    </form>
  )
}
