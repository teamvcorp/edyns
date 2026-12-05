import Image, { type StaticImageData } from 'next/image'
import heroCommunity from '@/public/images/hero-community.jpg'
import equalityCommunity from '@/public/images/equality-community.jpg'
import successStory from '@/public/images/success-story.jpg'
import ecosystem from '@/public/images/ecosystem.jpg'
import workingTogether from '@/public/images/working-together.jpg'
import renewedHousing from '@/public/images/renewed-housing.jpg'
import educationHub from '@/public/images/education-hub.jpg'
import sustainableTech from '@/public/images/sustainable-tech.jpg'
import propertyPartners from '@/public/images/property-partners.jpg'
import { Container } from '@/components/elements/container'
import { Eyebrow } from '@/components/elements/eyebrow'
import { Heading } from '@/components/elements/heading'
import { Subheading } from '@/components/elements/subheading'
import { Text } from '@/components/elements/text'
import { Card } from '@/components/elements/card'
import { ButtonLink, PlainButtonLink } from '@/components/elements/button'
import { Link } from '@/components/elements/link'
import { BuildingIcon } from '@/components/icons/building-icon'
import { EducationCapIcon } from '@/components/icons/education-cap-icon'
import { SunIcon } from '@/components/icons/sun-icon'
import { HeartIcon } from '@/components/icons/heart-icon'
import { KeyIcon } from '@/components/icons/key-icon'
import { ArrowNarrowRightIcon } from '@/components/icons/arrow-narrow-right-icon'
import { BanknotesIcon } from '@/components/icons/banknotes-icon'
import { SparklesIcon } from '@/components/icons/sparkles-icon'
import { SecretAdmin } from '@/components/site/secret-admin'
import { SISTER_PROGRAMS, type SisterProgram } from '@/lib/sister-programs'
import type { ComponentProps, ComponentType } from 'react'

// Card icon per sister program. Typed as a full Record so adding a program id in
// lib/sister-programs.ts without an icon here is a compile error, not a blank card.
const programIcons: Record<SisterProgram['id'], ComponentType<ComponentProps<'svg'>>> = {
  'homeschool-plus': EducationCapIcon,
  rallyup: BanknotesIcon,
  yotae: SunIcon, // calm (yoga) + energy (taekwondo)
  'spirit-of-santa': SparklesIcon,
}

// Pillar cards. `image` is optional: a card with a photo shows it on top; one without
// keeps just its icon. Add photos to public/images/ and import them above.
const pillars: {
  icon: ComponentType<ComponentProps<'svg'>>
  title: string
  body: string
  image?: { src: StaticImageData; alt: string }
}[] = [
  {
    icon: BuildingIcon,
    title: 'Housing',
    body: 'Stable, dignified homes managed in partnership with property owners who want their buildings to do more.',
    image: {
      src: renewedHousing,
      alt: 'A renovated brick apartment complex where neighbors relax on benches and children play in a splash fountain.',
    },
  },
  {
    icon: EducationCapIcon,
    title: 'Education',
    body: 'Learning and skills woven into where people live, so opportunity is never more than a doorstep away.',
    image: {
      src: educationHub,
      alt: 'Children and adults learning together with tablets and building blocks in a bright community learning room.',
    },
  },
  {
    icon: SunIcon,
    title: 'Sustainability',
    body: 'Resource-efficient buildings and programs that lower costs for residents and footprint for the planet.',
    image: {
      src: sustainableTech,
      alt: 'Solar panels and green roofs over homes, with rain barrels and residents tending vegetable gardens below.',
    },
  },
  {
    icon: HeartIcon,
    title: 'Equality',
    body: 'Fair access by design — transparent terms and shared upside for every partner and every tenant.',
    image: {
      src: equalityCommunity,
      alt: 'A diverse group of neighbors of all ages smiling together over notebooks outdoors.',
    },
  },
]

export default function Page() {
  return (
    <>
      <SecretAdmin />
      {/* Hero */}
      <section id="mission" className="py-20 sm:py-28">
        {/* Split hero: copy left, photo right (stacks on phones). Kept side-by-side rather than
            text-over-photo so the existing light/dark text colors stay readable. */}
        <Container className="grid items-center gap-12 lg:grid-cols-2">
          <div className="flex flex-col items-start gap-6">
            <Eyebrow>A life systems company</Eyebrow>
            <Heading>Housing, education, and opportunity — built as one system.</Heading>
            <Text size="lg" className="max-w-2xl text-pretty">
              <p>
                edynsgate connects property partners and tenants around a shared goal: homes that build stability,
                learning, sustainability, and equality together — not one at the expense of another.
              </p>
            </Text>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <ButtonLink href="/partners/login" size="lg">
                I’m a property partner
              </ButtonLink>
              <PlainButtonLink href="/tenants/login" size="lg">
                I’m a tenant <ArrowNarrowRightIcon />
              </PlainButtonLink>
            </div>
          </div>
          {/* Static import → Next reads width/height (no layout shift) and makes a blur
              placeholder. `preload` replaces the `priority` prop deprecated in Next 16;
              this is the above-the-fold (LCP) image, so it should load first. */}
          <Image
            src={heroCommunity}
            alt="A grandparent, parent, and child walk a garden path through a sunlit, solar-roofed housing community."
            preload
            placeholder="blur"
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="h-auto w-full rounded-3xl object-cover shadow-lg"
          />
        </Container>
      </section>

      {/* Pillars */}
      <section id="pillars" className="py-16">
        <Container className="flex flex-col gap-12">
          <div className="flex max-w-2xl flex-col gap-4">
            <Eyebrow>What we do</Eyebrow>
            <Subheading>Four pillars, one connected platform.</Subheading>
            <Text className="text-pretty">
              <p>Every program edynsgate runs is designed to reinforce the other three.</p>
            </Text>
          </div>
          {/* Wide banner of the whole community (solar, wind, homes, school, trails) to show
              the four pillars as one system. Cropped to 2:1; lazy-loaded below the fold. */}
          <Image
            src={ecosystem}
            alt="Aerial view of a connected community: solar-roofed homes, a solar carport, wind turbines, a school with a sports field, and walking trails through native gardens."
            placeholder="blur"
            sizes="(min-width: 1280px) 1216px, 100vw"
            className="aspect-2/1 w-full rounded-3xl object-cover"
          />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {pillars.map(({ icon: Icon, title, body, image }) => (
              <Card key={title} className="flex flex-col gap-4">
                {image && (
                  // Below the fold: lazy-loaded by default. `sizes` matches the grid
                  // (4 columns on lg, 2 on sm, 1 on phones) so phones get a small file.
                  <Image
                    src={image.src}
                    alt={image.alt}
                    placeholder="blur"
                    sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw"
                    className="aspect-4/3 w-full rounded-2xl object-cover"
                  />
                )}
                <span className="inline-flex size-10 items-center justify-center rounded-full bg-olive-950/5 text-olive-950 dark:bg-white/10 dark:text-white">
                  <Icon className="size-5" />
                </span>
                <h3 className="text-lg font-semibold text-olive-950 dark:text-white">{title}</h3>
                <Text className="text-sm/6">
                  <p>{body}</p>
                </Text>
              </Card>
            ))}
          </div>
        </Container>
      </section>

      {/* Audiences */}
      <section id="audiences" className="py-16">
        <Container className="flex flex-col gap-12">
          <div className="flex max-w-2xl flex-col gap-4">
            <Eyebrow>Who we serve</Eyebrow>
            <Subheading>Two partners. One platform.</Subheading>
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="flex flex-col items-start gap-5">
              {/* Pairs with the Tenants card photo: same crop and sizes. */}
              <Image
                src={propertyPartners}
                alt="A property owner shakes hands with the community redevelopment team outside a renovated building."
                placeholder="blur"
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="aspect-video w-full rounded-2xl object-cover object-top"
              />
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-olive-950/5 text-olive-950 dark:bg-white/10 dark:text-white">
                <BuildingIcon className="size-5" />
              </span>
              <Subheading className="text-2xl/8 sm:text-3xl/9">Property partners</Subheading>
              <Text className="text-pretty">
                <p>
                  Hand off problem property, keep 10% equity, and let us rehabilitate it with solar and gray-water reuse
                  — at no cost to you.
                </p>
              </Text>
              <Link href="/programs/property-partners">
                Learn more <ArrowNarrowRightIcon />
              </Link>
            </Card>
            <Card className="flex flex-col items-start gap-5">
              {/* Lazy-loaded (below the fold); 2 columns on lg, full width below. */}
              <Image
                src={successStory}
                alt="A smiling new tenant reaches for the keys to his home while family looks on from the doorway."
                placeholder="blur"
                sizes="(min-width: 1024px) 50vw, 100vw"
                className="aspect-video w-full rounded-2xl object-cover object-top"
              />
              <span className="inline-flex size-10 items-center justify-center rounded-full bg-olive-950/5 text-olive-950 dark:bg-white/10 dark:text-white">
                <KeyIcon className="size-5" />
              </span>
              <Subheading className="text-2xl/8 sm:text-3xl/9">Tenants</Subheading>
              <Text className="text-pretty">
                <p>
                  The Effort Exchange: work 35 hours a week and your rent and utilities are fully covered. Renting
                  elsewhere? We can pay your landlord and help you save for a car.
                </p>
              </Text>
              <Link href="/programs/tenants">
                Learn more <ArrowNarrowRightIcon />
              </Link>
            </Card>
          </div>
        </Container>
      </section>

      {/* Sister programs — data lives in lib/sister-programs.ts (shared with footer + JSON-LD) */}
      <section id="sister-programs" className="py-16">
        <Container className="flex flex-col gap-12">
          <div className="flex max-w-2xl flex-col gap-4">
            <Eyebrow>The VA Corp network</Eyebrow>
            <Subheading>Sister programs</Subheading>
            <Text className="text-pretty">
              <p>edynsgate is one part of a larger system. These programs share the same mission.</p>
            </Text>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SISTER_PROGRAMS.map((program) => {
              const Icon = programIcons[program.id]
              return (
                <Card key={program.id} className="flex flex-col items-start gap-4">
                  <span className="inline-flex size-10 items-center justify-center rounded-full bg-olive-950/5 text-olive-950 dark:bg-white/10 dark:text-white">
                    <Icon className="size-5" />
                  </span>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-lg font-semibold text-olive-950 dark:text-white">{program.name}</h3>
                    <p className="text-sm/6 text-olive-700 dark:text-olive-400">{program.category}</p>
                  </div>
                  <Text className="text-sm/6">
                    <p>{program.description}</p>
                  </Text>
                  {/* External link: new tab + rel="noopener" so the opened site can't
                      reach back via window.opener (reverse tabnabbing). Kept dofollow
                      (no "nofollow") on purpose for network SEO. mt-auto pins links
                      to the bottom so cards of different text lengths line up. */}
                  <Link href={program.href} target="_blank" rel="noopener" className="mt-auto">
                    Visit {program.name}
                    <span className="sr-only"> (opens in a new tab)</span>
                    <ArrowNarrowRightIcon />
                  </Link>
                </Card>
              )
            })}
          </div>
        </Container>
      </section>

      {/* Call to action */}
      <section className="py-16">
        <Container>
          {/* Closing panel: copy left, "everything working together" photo right (stacks on phones). */}
          <Card className="grid items-center gap-10 bg-olive-950 p-10 ring-0 sm:p-16 lg:grid-cols-2 dark:bg-olive-900">
            <div className="flex flex-col items-start gap-6">
              <Subheading className="max-w-2xl text-white">Ready to build housing that does more?</Subheading>
              <Text className="max-w-xl text-olive-300">
                <p>Join edynsgate as a property partner, or sign in to your tenant portal to get started.</p>
              </Text>
              <div className="flex flex-wrap items-center gap-3">
                <ButtonLink href="/partners/login" size="lg" color="light">
                  Become a partner
                </ButtonLink>
                <PlainButtonLink href="/tenants/login" size="lg" color="light">
                  Tenant log in <ArrowNarrowRightIcon />
                </PlainButtonLink>
              </div>
            </div>
            <Image
              src={workingTogether}
              alt="Everything working together: families walking past a hands-on science table, community gardeners, a light-rail train, wind turbines, and solar-roofed homes."
              placeholder="blur"
              sizes="(min-width: 1024px) 40vw, 100vw"
              className="h-auto w-full rounded-2xl object-cover"
            />
          </Card>
        </Container>
      </section>
    </>
  )
}
