import type { Metadata } from 'next'
import Image from 'next/image'
import dealerShowroom from '@/public/images/dealer-showroom.jpg'
import { Container } from '@/components/elements/container'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Heading } from '@/components/elements/heading'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Card } from '@/components/elements/card'
import { ButtonLink, PlainButtonLink } from '@/components/elements/button'
import { ArrowNarrowRightIcon } from '@/components/icons/arrow-narrow-right-icon'
import { HeartIcon } from '@/components/icons/heart-icon'
import { BanknotesIcon } from '@/components/icons/banknotes-icon'
import { KeyIcon } from '@/components/icons/key-icon'
import { SparklesIcon } from '@/components/icons/sparkles-icon'

/**
 * Dealer partner marketing page. The deal (decided 2026-12-05): dealers DONATE
 * cars to the nonprofit partner or SELL them to the program at a discount.
 * Flow is real: sign up (/partners/enroll?type=dealer) → offer cars in the portal
 * (lib/car-offers.ts) → we review → pickup + title → the car joins the catalog.
 *
 * Keep tax wording general ("may be tax-deductible", "consult your tax advisor"):
 * deductibility depends on the donor and the vehicle's use/sale.
 */

export const metadata: Metadata = {
  title: 'Dealer partners',
  description:
    'Car dealers: donate vehicles to our nonprofit partner or sell them to the edynsgate Car Program at a discount, and help working people get reliable transportation.',
}

const ways = [
  {
    icon: HeartIcon,
    title: 'Donate a car',
    body: 'Give a vehicle to our nonprofit partner, The Von Der Becke Academy Corp. Donations may be tax-deductible — consult your tax advisor. We provide the donation paperwork.',
  },
  {
    icon: BanknotesIcon,
    title: 'Sell at a discount',
    body: 'Move trade-ins and aged inventory quickly. Offer cars to the program below retail; we agree a price and pay on transfer of title.',
  },
]

const steps = [
  {
    title: 'Enroll as a dealer partner',
    body: 'Create a partner account and choose “Car dealer”. It takes a few minutes.',
  },
  {
    title: 'Offer cars from your portal',
    body: 'Add the year, make, model, mileage, VIN and photos — donate or name your price.',
  },
  {
    title: 'We review and accept',
    body: 'Our team checks each offer and replies in your portal, then arranges pickup and the title transfer.',
  },
  {
    title: 'Your car goes to work',
    body: 'The car joins the Car Program fleet and is provided — with insurance — to a member who needs it.',
  },
]

const benefits = [
  {
    icon: KeyIcon,
    title: 'Real impact',
    body: 'Reliable transportation keeps people employed. Your cars help members get to work and stay there.',
  },
  {
    icon: SparklesIcon,
    title: 'Simple process',
    body: 'One portal for every offer, with clear status from review to pickup.',
  },
  {
    icon: BanknotesIcon,
    title: 'Clear terms',
    body: 'Donation or sale — you choose per car. No consignment, no ongoing obligations.',
  },
]

export default function DealerPartnersPage() {
  return (
    <>
      <section className="py-20 sm:py-28">
        {/* Split hero like the other program pages: copy left, photo right, stacked on phones. */}
        <Container className="grid items-center gap-12 lg:grid-cols-2">
          <div className="flex flex-col items-start gap-6">
            <Eyebrow>Dealer partners</Eyebrow>
            <Heading>Put your cars to work for your community.</Heading>
            <Text size="lg" className="max-w-2xl text-pretty">
              <p>
                The edynsgate Car Program provides reliable cars — insurance included — to working people who need them.
                Dealers make it possible: donate vehicles to our nonprofit partner, or sell them to the program at a
                discount.
              </p>
            </Text>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <ButtonLink href="/partners/enroll?type=dealer" size="lg">
                Become a dealer partner
              </ButtonLink>
              <PlainButtonLink href="#how-it-works" size="lg">
                See how it works <ArrowNarrowRightIcon />
              </PlainButtonLink>
            </div>
          </div>
          {/* Above the fold (LCP) → preload (Next 16's replacement for `priority`). */}
          {/* figcaption: the photo shows real vehicle brands — state there is no implied partnership. */}
          <figure className="flex flex-col gap-2">
            <Image
              src={dealerShowroom}
              alt="Families talk with dealership staff in a bright showroom beside a community impact partnership desk."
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

      <section className="py-16">
        <Container className="flex flex-col gap-12">
          <div className="flex max-w-2xl flex-col gap-4">
            <Eyebrow>Two ways to partner</Eyebrow>
            <Subheading>Donate or sell — your choice, car by car.</Subheading>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            {ways.map(({ icon: Icon, title, body }) => (
              <Card key={title} className="flex flex-col items-start gap-5">
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-olive-950/5 text-olive-950 dark:bg-white/10 dark:text-white">
                  <Icon className="size-5" />
                </span>
                <Subheading className="text-2xl/8 sm:text-3xl/9">{title}</Subheading>
                <Text className="text-pretty">
                  <p>{body}</p>
                </Text>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      <section id="how-it-works" className="py-16">
        <Container className="flex flex-col gap-12">
          <div className="flex max-w-2xl flex-col gap-4">
            <Eyebrow>How it works</Eyebrow>
            <Subheading>From your lot to a member’s driveway.</Subheading>
          </div>
          <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(({ title, body }, i) => (
              <li key={title}>
                <Card className="flex h-full flex-col gap-3">
                  <span className="font-display text-3xl text-olive-950 dark:text-white">{i + 1}</span>
                  <h3 className="text-lg font-semibold text-olive-950 dark:text-white">{title}</h3>
                  <Text className="text-sm/6">
                    <p>{body}</p>
                  </Text>
                </Card>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="py-16">
        <Container className="grid gap-6 sm:grid-cols-3">
          {benefits.map(({ icon: Icon, title, body }) => (
            <Card key={title} className="flex flex-col gap-4">
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-olive-950/5 text-olive-950 dark:bg-white/10 dark:text-white">
                <Icon className="size-5" />
              </span>
              <h3 className="text-lg font-semibold text-olive-950 dark:text-white">{title}</h3>
              <Text className="text-sm/6">
                <p>{body}</p>
              </Text>
            </Card>
          ))}
        </Container>
      </section>

      <section className="py-16">
        <Container>
          <Card className="flex flex-col items-start gap-6 bg-olive-950 p-10 ring-0 sm:p-16 dark:bg-olive-900">
            <Subheading className="max-w-2xl text-white">Ready to partner?</Subheading>
            <Text className="max-w-xl text-olive-300">
              <p>
                Enroll as a dealer partner and send your first offer today. Already a partner? Sign in to offer cars.
              </p>
            </Text>
            <div className="flex flex-wrap items-center gap-3">
              <ButtonLink href="/partners/enroll?type=dealer" size="lg" color="light">
                Become a dealer partner
              </ButtonLink>
              <PlainButtonLink href="/partners/login" size="lg" color="light">
                Partner log in <ArrowNarrowRightIcon />
              </PlainButtonLink>
            </div>
          </Card>
        </Container>
      </section>
    </>
  )
}
