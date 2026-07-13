import Image from 'next/image'
import Link from 'next/link'

import {PageIntro} from '@/components/PageIntro'
import {SiteFooter} from '@/components/SiteFooter'
import {SiteHeader} from '@/components/SiteHeader'
import {WorkCard} from '@/components/WorkCard'
import {sanityFetch} from '@/sanity/lib/fetch'
import {urlFor} from '@/sanity/lib/image'
import {
  featuredWorkQuery,
  pageByKeyQuery,
  siteSettingsQuery,
} from '@/sanity/lib/queries'
import type {PageContent, SiteSettings, WorkItem} from '@/sanity/lib/types'

const fallbackPage = {
  eyebrow: 'Interior & object design',
  title: 'Klára Opravilová',
  intro: 'Navrhuji interiéry, nábytek a objekty s důrazem na materiál, proporci a každodenní život.',
}

const fallbackWork: WorkItem[] = [
  {_id: 'fallback-1', title: 'Byt Na Výšinách', slug: 'byt-na-vysinach', workType: 'interior', year: 2026},
  {_id: 'fallback-2', title: 'Lavice Linie', slug: 'lavice-linie', workType: 'furniture', year: 2026},
  {_id: 'fallback-3', title: 'Váza Tání', slug: 'vaza-tani', workType: 'glass', year: 2026},
]

export default async function Home() {
  const [page, settings, featuredWork] = await Promise.all([
    sanityFetch<PageContent>({query: pageByKeyQuery, params: {pageKey: 'home', language: 'cs'}}),
    sanityFetch<SiteSettings>({query: siteSettingsQuery, params: {language: 'cs'}}),
    sanityFetch<WorkItem[]>({query: featuredWorkQuery, params: {language: 'cs'}}),
  ])

  const pageContent = page || fallbackPage
  const workItems = featuredWork?.length ? featuredWork : fallbackWork
  const heroUrl = page?.heroImage
    ? urlFor(page.heroImage).width(1800).height(1200).fit('crop').url()
    : undefined

  return (
    <main>
      <SiteHeader />
      <section className="hero">
        <div className="hero__copy">
          <PageIntro
            eyebrow={pageContent.eyebrow}
            title={settings?.title || pageContent.title || fallbackPage.title}
            intro={settings?.description || pageContent.intro}
          />
          <Link className="text-link" href="/work">Vybrané projekty ↘</Link>
        </div>
        <div className="hero__media">
          {heroUrl ? (
            <Image
              src={heroUrl}
              alt={page?.heroImage?.alt || ''}
              fill
              priority
              sizes="(max-width: 900px) 100vw, 55vw"
            />
          ) : (
            <div className="hero__fallback" aria-hidden="true" />
          )}
          <div className="flock-mark" aria-hidden="true">
            {Array.from({length: 13}, (_, index) => <span key={index} />)}
          </div>
          <p className="image-caption">Prostor / objekt / materiál</p>
        </div>
      </section>

      <section className="section section--work">
        <div className="section__heading">
          <p className="eyebrow">01 — Vybraná práce</p>
          <h2>Projekty napříč měřítkem.</h2>
          <Link className="text-link" href="/work">Celý archiv ↗</Link>
        </div>
        <div className="work-grid">
          {workItems.slice(0, 6).map((item, index) => (
            <WorkCard key={item._id} item={item} priority={index === 0} />
          ))}
        </div>
      </section>

      <section className="section statement">
        <p className="eyebrow">02 — Přístup</p>
        <h2>Interiér nekončí u stěn. Pokračuje v nábytku, světle, skle a drobných věcech, kterých se každý den dotýkáme.</h2>
        <Link className="text-link" href="/about">O studiu ↗</Link>
      </section>
      <SiteFooter />
    </main>
  )
}
