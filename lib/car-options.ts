/**
 * Client-safe car option lists (lib/cars.ts is server-only). Forms import these;
 * the server re-validates every posted value against the same arrays.
 */

export const CAR_STATUSES = ['draft', 'available', 'assigned', 'retired'] as const
export type CarStatus = (typeof CAR_STATUSES)[number]

export const CAR_STATUS_LABELS: Record<CarStatus, string> = {
  draft: 'Draft (not listed)',
  available: 'Available (listed on Browse cars)',
  assigned: 'Assigned to a tenant',
  retired: 'Retired (not listed)',
}

export const TRANSMISSIONS = ['automatic', 'manual'] as const
export type Transmission = (typeof TRANSMISSIONS)[number]

export const FUELS = ['gas', 'hybrid', 'electric', 'diesel'] as const
export type Fuel = (typeof FUELS)[number]

export const FUEL_LABELS: Record<Fuel, string> = {
  gas: 'Gas',
  hybrid: 'Hybrid',
  electric: 'Electric',
  diesel: 'Diesel',
}
