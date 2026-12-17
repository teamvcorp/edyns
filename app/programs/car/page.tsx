import type { Metadata } from 'next'
import Image from 'next/image'
import carProgramFamily from '@/public/images/car-program-family.jpg'
import { Container } from '@/components/elements/container'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Heading } from '@/components/elements/heading'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Card } from '@/components/elements/card'
import { ButtonLink, PlainButtonLink } from '@/components/elements/button'
import { ArrowNarrowRightIcon } from '@/components/icons/arrow-narrow-right-icon'
import { FingerprintIcon } from '@/components/icons/fingerprint-icon'
import { BanknotesIcon } from '@/components/icons/banknotes-icon'
import { ClockIcon } from '@/components/icons/clock-icon'
import { KeyIcon } from '@/components/icons/key-icon'
import { PROGRAMS, CAR_TRUST_MONTHS } from '@/lib/programs'
import { REQUIRED_WEEKLY_HOURS } from '@/lib/stripe'

/**
 * Car Program marketing page. Every number comes from lib/programs.ts (rates,
 * CAR_TRUST_MONTHS, REQUIRED_WEEKLY_HOURS) so the page can't drift from billing.
 * Rules mirror lib/car-assignments.ts: program-owned car, insurance paid,
 * returned if payments stop or the member leaves; the 10% is not savings.
 */

const carPct = Math.round(PROGRAMS.car_only.carRate * 100)

export const metadata: Metadata = {
  title: 'Car Program',
  description: `Pay ${carPct}% of your pay. After ${CAR_TRUST_MONTHS} months of payments, drive a program-owned car with insurance paid by edynsgate.`,
}

const steps = [
  {
    icon: FingerprintIcon,
    title: 'Enroll & verify',
    body: `Apply online. We verify your identity and income, and the program asks for ${REQUIRED_WEEKLY_HOURS} hours of work a week.`,
  },
  {
    icon: BanknotesIcon,
    title: `Pay ${carPct}% of your pay`,
    body: 'Your car program payment is collected automatically as a share of your pay — no loan, no credit check for the car.',
  },
  {
    icon: ClockIcon,
    title: `${CAR_TRUST_MONTHS}-month trust period`,
    body: `After ${CAR_TRUST_MONTHS} months of on-time payments, you’re ready for a car. Browse the program cars and request the one you’d like — staff confirm it fits your car tier.`,
  },
  {
    icon: KeyIcon,
    title: 'Drive — insurance included',
    body: 'We provide a program car and pay its insurance. Keep up your payments to keep driving it.',
  },
]

const rules = [
  'The car belongs to the program — edynsgate, or its nonprofit partner for donated cars. You drive it; you don’t own it.',
  'edynsgate pays the car’s insurance while you’re in the program.',
  'If payments stop or you leave the program, the car is returned.',
  `Your ${carPct}% is the program fee for the car. It isn’t savings and isn’t refunded.`,
  // Tiers (docs/plans/tiers.md): labels only on public pages — no dollar bands, no car values, no promises.
  `Every program car has a car tier based on its current value. Your verified income decides which car tiers fit you, and staff match you to a car in your tier. Tiers never change your ${carPct}%.`,
]

export default function CarProgramPage() {
  return (
    <>
      <section className="py-20 sm:py-28">
        {/* Split hero like the other program pages: copy left, photo right, stacked on phones. */}
        <Container className="grid items-center gap-12 lg:grid-cols-2">
          <div className="flex flex-col items-start gap-6">
            <Eyebrow>Car Program</Eyebrow>
            <Heading>Reliable wheels, insurance included.</Heading>
            <Text size="lg" className="max-w-2xl text-pretty">
              <p>
                Getting to work shouldn’t depend on a loan or a credit score. Pay {carPct}% of your pay, and after{' '}
                {CAR_TRUST_MONTHS} months of payments we provide a program car and pay its insurance.
              </p>
            </Text>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <ButtonLink href="/tenants/enroll?program=car_only" size="lg">
                Join the Car Program
              </ButtonLink>
              <PlainButtonLink href="/cars" size="lg">
                Browse cars <ArrowNarrowRightIcon />
              </PlainButtonLink>
            </div>
          </div>
          {/* Above the fold (LCP) → preload (Next 16's replacement for `priority`). */}
          {/* figcaption: the photo shows real vehicle brands — state there is no implied partnership. */}
          <figure className="flex flex-col gap-2">
            <Image
              src={carProgramFamily}
              alt="A parent in work clothes smiles as two children in school uniforms climb out of the family car outside their apartment."
              preload
              placeholder="blur"
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="h-auto w-full rounded-3xl object-cover shadow-lg"
            />
            <figcaption className="text-xs text-olive-600 dark:text-olive-500">
              Illustrative image. Vehicle brands shown do not imply a partnership or endorsement.
            </figcaption>
          </figure>
        </Container>
      </section>

      <section id="how-it-works" className="py-16">
        <Container className="flex flex-col gap-12">
          <div className="flex max-w-2xl flex-col gap-4">
            <Eyebrow>How it works</Eyebrow>
            <Subheading>Four steps to the driver’s seat.</Subheading>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <Card key={title} className="flex flex-col gap-4">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-olive-950/5 text-olive-950 dark:bg-white/10 dark:text-white">
                  <Icon className="size-5" />
                </span>
                <h3 className="text-lg font-semibold text-olive-950 dark:text-white">
                  {i + 1}. {title}
                </h3>
                <Text className="text-sm/6">
                  <p>{body}</p>
                </Text>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container className="grid gap-6 lg:grid-cols-2">
          <Card className="flex flex-col gap-4">
            <Subheading className="text-2xl/8 sm:text-3xl/9">Two ways to join</Subheading>
            <Text className="text-pretty">
              <p>
                <strong>{PROGRAMS.car_only.label}</strong> — {PROGRAMS.car_only.summary}
              </p>
              <p>
                <strong>{PROGRAMS.own_landlord_car.label}</strong> — {PROGRAMS.own_landlord_car.summary}
              </p>
            </Text>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/tenants/enroll?program=car_only">Car Program</ButtonLink>
              <ButtonLink href="/tenants/enroll?program=own_landlord_car" color="light">
                Home + Car
              </ButtonLink>
            </div>
          </Card>
          <Card className="flex flex-col gap-4">
            <Subheading className="text-2xl/8 sm:text-3xl/9">The rules, plainly</Subheading>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm/6 text-olive-700 dark:text-olive-400">
              {rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </Card>
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <Card className="flex flex-col items-start gap-6 bg-olive-950 p-10 ring-0 sm:p-16 dark:bg-olive-900">
            <Subheading className="max-w-2xl text-white">Are you a car dealer?</Subheading>
            <Text className="max-w-xl text-olive-300">
              <p>
                Donate vehicles to our nonprofit partner or sell them to the program at a discount — and put people on
                the road to work.
              </p>
            </Text>
            <ButtonLink href="/programs/dealers" size="lg" color="light">
              Become a dealer partner
            </ButtonLink>
          </Card>
        </Container>
      </section>
    </>
  )
}
