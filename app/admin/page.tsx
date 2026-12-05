import type { Metadata } from 'next'
import { requireRole } from '@/lib/dal'
import { listAllProperties } from '@/lib/properties'
import { listTenants } from '@/lib/tenants'
import { listAllRequests } from '@/lib/moveins'
import { listAllPayoutRequests } from '@/lib/payouts'
import { listAllInvoices } from '@/lib/invoices'
import { countActiveRepairs } from '@/lib/repairs'
import { countCarsByStatus } from '@/lib/cars'
import { countPendingCarRequests } from '@/lib/car-requests'
import { countPendingCarOffers } from '@/lib/car-offers'
import { PortalShell } from '@/components/site/portal-shell'
import { Card } from '@/components/elements/card'
import { Text } from '@/components/elements/text'
import { ButtonLink } from '@/components/elements/button'
import { PROGRAMS, programOf } from '@/lib/programs'

export const metadata: Metadata = { title: 'Admin' }

export default async function AdminPage() {
  await requireRole('admin', '/admin/login')
  const [properties, tenants, requests, payouts, invoices, activeRepairs, carCounts, carRequests, carOffers] = await Promise.all([
    listAllProperties(),
    listTenants(),
    listAllRequests(),
    listAllPayoutRequests(),
    listAllInvoices(),
    countActiveRepairs(),
    countCarsByStatus(),
    countPendingCarRequests(),
    countPendingCarOffers(),
  ])
  const pending = properties.filter((p) => p.status === 'pending').length
  const pendingTenants = tenants.filter((t) => t.status === 'pending').length
  const programChanges = tenants.filter((t) => t.programChange?.status === 'pending').length
  const pendingMoveIns = requests.filter((r) => r.status === 'requested').length
  const pendingPayouts = payouts.filter((p) => p.status === 'requested').length
  const openInvoices = invoices.filter((i) => i.status === 'sent' || i.status === 'accepted').length
  const activeRent = tenants.filter((t) => t.billing?.status === 'active').length
  const rentAttention = tenants.filter(
    (t) => t.billing?.status === 'past_due' || t.billing?.status === 'paused',
  ).length
  const ownLandlordTenants = tenants.filter(
    (t) => t.status === 'approved' && PROGRAMS[programOf(t)].outsideLandlord,
  ).length

  return (
    <PortalShell eyebrow="Administration" title="Admin dashboard">
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Property review</h3>
            <Text className="text-sm/6">
              <p>
                {pending} propert{pending === 1 ? 'y' : 'ies'} awaiting approval.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/properties">Review properties</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Tenant applications</h3>
            <Text className="text-sm/6">
              <p>
                {pendingTenants} application{pendingTenants === 1 ? '' : 's'} awaiting review
                {programChanges > 0 ? `, ${programChanges} program change request${programChanges === 1 ? '' : 's'}` : ''}.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/tenants">Review applications</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Cars</h3>
            <Text className="text-sm/6">
              <p>
                {carCounts.available} available · {carCounts.assigned} assigned · {carRequests} car request
                {carRequests === 1 ? '' : 's'} · {carOffers} new dealer offer{carOffers === 1 ? '' : 's'}.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/cars">Manage cars</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Move-in requests</h3>
            <Text className="text-sm/6">
              <p>
                {pendingMoveIns} request{pendingMoveIns === 1 ? '' : 's'} awaiting review.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/move-ins">Review move-ins</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Repair requests</h3>
            <Text className="text-sm/6">
              <p>
                {activeRepairs} request{activeRepairs === 1 ? '' : 's'} open, scheduled or in progress.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/repairs">Review repairs</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Rent & revenue</h3>
            <Text className="text-sm/6">
              <p>
                {activeRent} active rent subscription{activeRent === 1 ? '' : 's'}
                {rentAttention > 0 ? `, ${rentAttention} need${rentAttention === 1 ? 's' : ''} attention` : ''}. Projected
                income, upcoming drafts, and payment history.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/revenue">View revenue</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Landlord payments</h3>
            <Text className="text-sm/6">
              <p>
                {ownLandlordTenants} tenant{ownLandlordTenants === 1 ? '' : 's'} whose rent we pay to an outside
                landlord.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/landlord-payments">Review landlord payments</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Payout requests</h3>
            <Text className="text-sm/6">
              <p>
                {pendingPayouts} payout{pendingPayouts === 1 ? '' : 's'} awaiting approval.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/payouts">Review payouts</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Partners</h3>
            <Text className="text-sm/6">
              <p>Manage and edit property-partner accounts.</p>
            </Text>
          </div>
          <ButtonLink href="/admin/partners">Manage partners</ButtonLink>
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h3 className="text-lg font-semibold text-olive-950 dark:text-white">Project invoices</h3>
            <Text className="text-sm/6">
              <p>
                {openInvoices} open invoice{openInvoices === 1 ? '' : 's'} awaiting response or completion.
              </p>
            </Text>
          </div>
          <ButtonLink href="/admin/invoices">Manage invoices</ButtonLink>
        </div>
      </Card>

    </PortalShell>
  )
}
