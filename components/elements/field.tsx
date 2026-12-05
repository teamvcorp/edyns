import type { ComponentProps } from 'react'
import { inputClass } from './input'

/**
 * Labelled form input with an inline error — the shared version of the private
 * `Field` copies listed as CODEMAP D1. New forms use this; older forms can move
 * over when touched.
 *
 * Pass `error` from the action state; `defaultValue` should prefer the echoed
 * value (`state?.values?.[name]`) so a failed submit doesn't wipe the field.
 */
export function Field({
  label,
  name,
  error,
  required = true,
  className,
  ...input
}: { label: string; name: string; error?: string } & Omit<ComponentProps<'input'>, 'name'>) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-medium text-olive-950 dark:text-white ${className ?? ''}`}>
      <span>
        {label}
        {!required && <span className="font-normal text-olive-500"> (optional)</span>}
      </span>
      <input
        name={name}
        required={required}
        aria-invalid={error ? true : undefined}
        className={inputClass}
        {...input}
      />
      {error && (
        <span role="alert" className="text-xs font-normal text-red-600 dark:text-red-400">
          {error}
        </span>
      )}
    </label>
  )
}

/** Matching <select> wrapper. */
export function SelectField({
  label,
  name,
  error,
  options,
  className,
  ...select
}: {
  label: string
  name: string
  error?: string
  options: { value: string; label: string }[]
} & Omit<ComponentProps<'select'>, 'name'>) {
  return (
    <label className={`flex flex-col gap-1.5 text-sm font-medium text-olive-950 dark:text-white ${className ?? ''}`}>
      {label}
      <select name={name} aria-invalid={error ? true : undefined} className={inputClass} {...select}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="text-xs font-normal text-red-600 dark:text-red-400">
          {error}
        </span>
      )}
    </label>
  )
}
