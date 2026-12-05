'use client'

import { useActionState } from 'react'
import { Button } from '@/components/elements/button'
import { requestCarAction, type CarRequestState } from '@/app/actions/cars'

/** "Request this car" — the server re-checks program, approval, active car, and availability. */
export function RequestCarButton({ carId }: { carId: string }) {
  const [state, action, pending] = useActionState<CarRequestState, FormData>(requestCarAction, undefined)

  if (state?.ok) {
    return (
      <p role="status" className="text-sm font-medium text-olive-700 dark:text-olive-300">
        {state.ok}
      </p>
    )
  }

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="carId" value={carId} />
      <Button type="submit" size="lg" disabled={pending} className="w-fit disabled:opacity-60">
        {pending ? 'Sending…' : 'Request this car'}
      </Button>
      {state?.error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {state.error}
        </p>
      )}
    </form>
  )
}
