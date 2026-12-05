import type { Metadata } from 'next'
import { Container } from '@/components/elements/container'
import { Card } from '@/components/elements/card'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Link } from '@/components/elements/link'
import { EnrollForm } from '@/components/auth/enroll-form'

export const metadata: Metadata = { title: 'Partner enrollment' }

/** One sign-up for both partner kinds; `?type=dealer` preselects Car dealer (re-validated server-side). */
export default async function PartnerEnrollPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const { type } = await searchParams
  const dealer = type === 'dealer'

  return (
    <section className="py-16 sm:py-20">
      <Container className="flex max-w-2xl flex-col">
        <Card className="flex flex-col gap-6 p-8 sm:p-10">
          <div className="flex flex-col gap-2">
            <Eyebrow>{dealer ? 'Dealer partners' : 'Partners'}</Eyebrow>
            <Subheading className="text-3xl/9">Enroll as a partner</Subheading>
            <Text className="text-sm/6">
              <p>
                Tell us a bit about you to get started.{' '}
                {dealer
                  ? 'You can offer cars to the program after your account is created.'
                  : 'Property owners add properties after the account is created; car dealers offer cars.'}
              </p>
            </Text>
          </div>

          <EnrollForm defaultType={dealer ? 'dealer' : 'property'} />

          <div className="text-sm text-olive-700 dark:text-olive-400">
            Already enrolled? <Link href="/partners/login">Sign in</Link>
          </div>
        </Card>
      </Container>
    </section>
  )
}
