import { sessionWithRole } from '@/lib/dal'
import { readValuationReport } from '@/lib/car-valuations'
import { EXTENSION } from '@/lib/files'

/**
 * Admin-only viewer for a car valuation report (encrypted in Mongo,
 * lib/car-valuations.ts). The ONLY way to read one: there is no public URL.
 * Mirrors the lease/paystub routes: auth first, decrypt on request, never cache.
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string; valuationId: string }> },
): Promise<Response> {
  const session = await sessionWithRole('admin')
  if (!session) return new Response('Unauthorized', { status: 401 })

  const { id, valuationId } = await ctx.params
  const file = await readValuationReport(id, valuationId)
  if (!file) return new Response('Not found', { status: 404 })

  return new Response(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.contentType,
      // Inline so PDFs/images open in the tab; fixed filename (no user input).
      'Content-Disposition': `inline; filename="valuation.${EXTENSION[file.contentType]}"`,
      'Cache-Control': 'private, no-store, max-age=0',
      // Type was verified from the bytes; forbid the browser from guessing otherwise.
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  })
}
