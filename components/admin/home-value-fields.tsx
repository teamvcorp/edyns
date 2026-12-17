'use client'

import { useState } from 'react'
import { inputClass } from '@/components/elements/input'
import { defaultProgramValue, homeTierForValue, parseDollarsToCents, tierRangeText } from '@/lib/tier-rules'
import { tierText } from '@/lib/tiers'
import { formatCents } from '@/lib/format'
import { PROGRAM_VALUE_MARKUP } from '@/lib/programs'

const labelClass = 'flex flex-col gap-1.5 text-sm font-medium text-olive-950 dark:text-white'

/**
 * ADMIN-ONLY home value inputs (purchase cost + optional program value override)
 * with a LIVE PREVIEW of the derived tier. The preview is a convenience only —
 * the server re-derives the tier from the posted value (lib/property-input.ts
 * parseHomeValueFields → lib/properties.ts) and ignores anything else.
 */
export function HomeValueFields({
  initialCostDollars,
  initialValueDollars,
  errors,
  hint,
}: {
  initialCostDollars?: string
  initialValueDollars?: string
  errors?: { purchaseCost?: string; programValue?: string }
  /** e.g. the partner's asking price / assessed value, to help pick a cost. */
  hint?: string
}) {
  const [cost, setCost] = useState(initialCostDollars ?? '')
  const [value, setValue] = useState(initialValueDollars ?? '')

  // Same math the server runs, for the preview line.
  const costCents = parseDollarsToCents(cost)
  const valueCents = parseDollarsToCents(value)
  const usedCents =
    typeof valueCents === 'number' ? valueCents : typeof costCents === 'number' ? defaultProgramValue(costCents) : null
  const tier = usedCents === null ? null : homeTierForValue(usedCents)
  let preview: string
  if (costCents === 'invalid' || valueCents === 'invalid') preview = 'Enter dollar amounts only.'
  else if (usedCents === null) preview = 'No value yet → Tier pending (required before approving).'
  else if (tier === null) preview = `${formatCents(usedCents)} looks too large — check the amount.`
  else
    preview = `Program value ${formatCents(usedCents)}${typeof valueCents === 'number' ? ' (override)' : ` (${PROGRAM_VALUE_MARKUP} × cost)`} → ${tierText(tier)} (${tierRangeText('home', tier)})`

  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          <span>
            Purchase cost (USD) <span className="font-normal text-olive-500">(admin only)</span>
          </span>
          <input
            name="purchaseCost"
            inputMode="decimal"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            aria-invalid={errors?.purchaseCost ? true : undefined}
            className={inputClass}
          />
          {errors?.purchaseCost && (
            <span role="alert" className="text-xs font-normal text-red-600 dark:text-red-400">
              {errors.purchaseCost}
            </span>
          )}
        </label>
        <label className={labelClass}>
          <span>
            Program value override (USD) <span className="font-normal text-olive-500">(optional)</span>
          </span>
          <input
            name="programValue"
            inputMode="decimal"
            value={value}
            placeholder={`Blank = ${PROGRAM_VALUE_MARKUP} × purchase cost`}
            onChange={(e) => setValue(e.target.value)}
            aria-invalid={errors?.programValue ? true : undefined}
            className={inputClass}
          />
          {errors?.programValue && (
            <span role="alert" className="text-xs font-normal text-red-600 dark:text-red-400">
              {errors.programValue}
            </span>
          )}
        </label>
      </div>
      <p className="text-sm text-olive-700 dark:text-olive-300" aria-live="polite">
        {preview}
      </p>
      <p className="text-xs text-olive-600 dark:text-olive-500">
        The tier is set from the program value — used only to match families by verified income. It never changes what a
        tenant pays, is never shown publicly, and is never used for donor receipts.
        {hint ? ` ${hint}` : ''}
      </p>
    </div>
  )
}

/** Form defaults for an existing home: blank override when the stored value is just the default markup. */
export function homeValueDefaults(p: { purchaseCostCents?: number; programValueCents?: number } | undefined): {
  initialCostDollars: string
  initialValueDollars: string
} {
  const cost = p?.purchaseCostCents
  const value = p?.programValueCents
  const isDefault = cost !== undefined && value !== undefined && defaultProgramValue(cost) === value
  return {
    initialCostDollars: cost !== undefined ? String(cost / 100) : '',
    initialValueDollars: value !== undefined && !isDefault ? String(value / 100) : '',
  }
}
