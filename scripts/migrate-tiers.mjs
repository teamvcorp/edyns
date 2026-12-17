// One-off tier migration (docs/plans/tiers.md). DRY RUN by default — read-only.
//
//   Dry run:  node --env-file=.env.local scripts/migrate-tiers.mjs
//   Apply:    node --env-file=.env.local scripts/migrate-tiers.mjs --apply
//
// Lists every property and car with its old tier, its program value (if any)
// and its new tier. Only the stored `tier` field is ever written, and only for
// records that HAVE a program value. Records without one are listed as
// "needs value" and left unchanged (homes show "Tier pending" in the app).
// --apply logs each write; each write is conditional on the value not having
// changed since it was read, so a concurrent admin edit is never overwritten.
//
// Reads MONGODB_URI / MONGODB_DATABASE (Node's --env-file loads them). Prints the
// target host + database first — check it before using --apply.
import { MongoClient } from 'mongodb'
import {
  HOME_BAND_TOPS_CENTS,
  CAR_BAND_TOPS_CENTS,
  planRecord,
  formatPlanLine,
  summarize,
} from './lib/tier-migration.mjs'

const apply = process.argv.includes('--apply')
const unknown = process.argv.slice(2).filter((a) => a !== '--apply')
if (unknown.length) {
  console.error(`Unknown argument(s): ${unknown.join(' ')}. Use no arguments for a dry run, or --apply.`)
  process.exit(1)
}

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DATABASE ?? 'edyns'
if (!uri) {
  console.error('Missing MONGODB_URI. Run with: node --env-file=.env.local scripts/migrate-tiers.mjs')
  process.exit(1)
}
// Host only — never print credentials.
let host = '(unparsed host)'
try {
  host = new URL(uri).hostname
} catch {
  // mongodb:// URIs with several hosts don't parse as one URL; the database name is still shown.
}
console.log(`Target: ${host} / database "${dbName}"`)
console.log(apply ? 'MODE: APPLY — tiers will be written.\n' : 'MODE: DRY RUN — nothing will be written.\n')

const client = new MongoClient(uri)
try {
  await client.connect()
  const db = client.db(dbName)

  // Only the fields the plan needs (no PII beyond a short label).
  const properties = await db
    .collection('properties')
    .find({}, { projection: { tier: 1, programValueCents: 1, status: 1, 'address.line1': 1, 'address.city': 1 } })
    .sort({ createdAt: 1 })
    .toArray()
  const cars = await db
    .collection('cars')
    .find({}, { projection: { tier: 1, programValueCents: 1, status: 1, year: 1, make: 1, model: 1 } })
    .sort({ createdAt: 1 })
    .toArray()

  const sections = [
    {
      name: 'PROPERTIES',
      col: db.collection('properties'),
      docs: properties,
      tops: HOME_BAND_TOPS_CENTS,
      label: (d) => `${d._id} ${[d.address?.line1, d.address?.city].filter(Boolean).join(', ')}`,
    },
    {
      name: 'CARS',
      col: db.collection('cars'),
      docs: cars,
      tops: CAR_BAND_TOPS_CENTS,
      label: (d) => `${d._id} ${[d.year, d.make, d.model].filter(Boolean).join(' ')}`,
    },
  ]

  for (const s of sections) {
    console.log(`${s.name} (${s.docs.length})`)
    const plans = []
    for (const d of s.docs) {
      const plan = planRecord(d, s.tops)
      plans.push(plan)
      console.log(formatPlanLine(s.label(d), String(d.status ?? '—'), plan))
      if (apply && plan.action === 'set') {
        // Conditional on the value we planned from → never clobbers a concurrent edit.
        const res = await s.col.updateOne(
          { _id: d._id, programValueCents: plan.valueCents },
          { $set: { tier: plan.newTier } },
        )
        console.log(
          res.modifiedCount === 1
            ? `    WROTE ${s.name.toLowerCase()} ${d._id}: tier ${plan.oldTier ?? '—'} → ${plan.newTier}`
            : `    SKIPPED ${d._id}: value changed since read — re-run to re-plan`,
        )
      }
    }
    const c = summarize(plans)
    console.log(
      `  → ${c.set} to update, ${c.ok} already correct, ${c['needs value']} need a value, ${c['invalid value']} with an invalid value\n`,
    )
  }
  if (!apply) console.log('Dry run only. Review the list above, then re-run with --apply to write.')
} catch (err) {
  // Message only — driver errors can include connection details.
  console.error('Migration failed:', err instanceof Error ? err.message : String(err))
  process.exitCode = 1
} finally {
  await client.close()
}
