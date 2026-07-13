import {PageIntro} from '@/components/PageIntro'
import {SiteFooter} from '@/components/SiteFooter'
import {SiteHeader} from '@/components/SiteHeader'
import {sanityFetch} from '@/sanity/lib/fetch'
import {pageByKeyQuery} from '@/sanity/lib/queries'
import type {PageContent} from '@/sanity/lib/types'

export default async function AboutPage() {
  const page = await sanityFetch<PageContent>({
    query: pageByKeyQuery,
    params: {pageKey: 'about', language: 'cs'},
  })

  return (
    <main>
      <SiteHeader />
      <PageIntro
        eyebrow={page?.eyebrow || 'Studio'}
        title={page?.title || 'O studiu'}
        intro={
          page?.intro ||
          'Klára Opravilová navrhuje interiéry, nábytek a objekty mezi užitkem a osobním výrazem.'
        }
      />
      <section className="text-section">
        <p className="eyebrow">Profil</p>
        <p>
          {page?.body ||
            'Každý projekt začíná pozorováním místa, lidí a způsobu, jakým se prostor skutečně používá. Výsledkem jsou klidné, hmatatelné návrhy s důrazem na detail a dlouhou životnost.'}
        </p>
      </section>
      <SiteFooter />
    </main>
  )
}
