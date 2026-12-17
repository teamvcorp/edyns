'use client'

import { useActionState, useState } from 'react'
import { Button } from '@/components/elements/button'
import { inputClass } from '@/components/elements/input'
import { assignCarAction, returnCarAction, type CarFormState } from '@/app/actions/car-assignments'

const labelClass = 'flex flex-col gap-1.5 text-sm font-medium text-olive-950 dark:text-white'

function Status({ state }: { state: CarFormState }) {
  if (state?.error)
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {state.error}
      </p>
    )
  if (state?.ok)
    return (
      <p role="status" className="text-sm text-olive-700 dark:text-olive-300">
        {state.ok}
      </p>
    )
  return null
}

/** One catalog car in the picker. `aboveTier` = needs a family-size override reason (rule 5). */
export type AssignableCar = { id: string; label: string; aboveTier?: boolean }

/**
 * Provide a program-owned car from the catalog (lib/cars.ts — reserved atomically
 * and hidden from Browse cars). Tier rules (docs/plans/tiers.md) are enforced on
 * the server: verified income, a valuation ≤ 30 days old, value ≤ the tenant's
 * max (rule 1) and the "2 below" placement tier unless an override reason is
 * given (rule 5). The server also enforces the trust period unless "early" is ticked.
 */
export function AssignCarForm({
  tenantId,
  trusted,
  cars = [],
  requestedCarId,
}: {
  tenantId: string
  trusted: boolean
  /** Available catalog cars, labelled with tier / seats / valuation status by the page. */
  cars?: AssignableCar[]
  /** The tenant's pending "Request this car", preselected when still available. */
  requestedCarId?: string
}) {
  const [state, action, pending] = useActionState<CarFormState, FormData>(assignCarAction, undefined)
  const initial = requestedCarId && cars.some((c) => c.id === requestedCarId) ? requestedCarId : ''
  const [carId, setCarId] = useState(initial)
  const needsOverride = cars.find((c) => c.id === carId)?.aboveTier === true
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="tenantId" value={tenantId} />
      <label className={labelClass}>
        Catalog car
        <select name="carId" required value={carId} onChange={(e) => setCarId(e.target.value)} className={inputClass}>
          <option value="" disabled>
            {cars.length ? 'Select a car…' : 'No available cars in the catalog'}
          </option>
          {cars.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
              {c.id === requestedCarId ? ' (requested)' : ''}
            </option>
          ))}
        </select>
      </label>
      {needsOverride && (
        <label className={labelClass}>
          Family-size override reason (required for a car above the placement tier)
          <input
            name="overrideReason"
            required
            maxLength={500}
            placeholder="e.g. Household of 7 — needs 8 seats; no lower-tier car with enough seats"
            className={inputClass}
          />
        </label>
      )}
      <label className={labelClass}>
        Vehicle description (optional — taken from the catalog)
        <input name="vehicle" maxLength={200} placeholder="2019 Honda Civic LX, silver" className={inputClass} />
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={labelClass}>
          VIN (optional)
          <input name="vin" maxLength={100} className={inputClass} />
        </label>
        <label className={labelClass}>
          Plate (optional)
          <input name="plate" maxLength={100} className={inputClass} />
        </label>
        <label className={labelClass}>
          Insurance (optional)
          <input name="insurance" maxLength={200} placeholder="Insurer + policy #" className={inputClass} />
        </label>
      </div>
      <label className={labelClass}>
        Notes (optional)
        <input name="notes" maxLength={500} placeholder="Pickup details, condition" className={inputClass} />
      </label>
      {!trusted && (
        <label className="flex items-start gap-2 text-sm text-olive-950 dark:text-white">
          <input type="checkbox" name="early" className="mt-1" />
          <span>Provide early — before the trust period ends.</span>
        </label>
      )}
      <Status state={state} />
      <Button type="submit" disabled={pending} className="w-fit disabled:opacity-60">
        {pending ? 'Saving…' : 'Assign car'}
      </Button>
    </form>
  )
}

/** Car comes back (stopped paying / left the program). */
export function ReturnCarForm({ assignmentId }: { assignmentId: string }) {
  const [state, action, pending] = useActionState<CarFormState, FormData>(returnCarAction, undefined)
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <label className={labelClass}>
        Reason for return
        <input
          name="reason"
          required
          maxLength={500}
          placeholder="e.g. Stopped paying, left the program"
          className={inputClass}
        />
      </label>
      <Status state={state} />
      <Button type="submit" disabled={pending} className="w-fit disabled:opacity-60">
        {pending ? 'Saving…' : 'Mark car returned'}
      </Button>
    </form>
  )
}
