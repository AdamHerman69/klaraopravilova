import Link from 'next/link'

import {PageIntro} from '@/components/PageIntro'
import {SiteFooter} from '@/components/SiteFooter'
import {SiteHeader} from '@/components/SiteHeader'
import {WorkCard} from '@/components/WorkCard'
import {sanityFetch} from '@/sanity/lib/fetch'
import {workItemsQuery} from '@/sanity/lib/queries'
import type {WorkItem} from '@/sanity/lib/types'

const filters = [
  {label: 'Vše', value: 'all'},
  {label: 'Interiéry', value: 'interior'},
  {label: 'Nábytek', value: 'furniture'},
  {label: 'Sklo', value: 'glass'},
  {label: 'Objekty', value: 'object'},
  {label: 'Výzkum', value: 'research'},
]

export default async function WorkPage({searchParams}: PageProps<'/work'>) {
  const requestedType = (await searchParams).type
  const activeType = typeof requestedType === 'string' ? requestedType : 'all'
  const workItems = await sanityFetch<WorkItem[]>({
    query: workItemsQuery,
    params: {language: 'cs'},
  })
  const items = (workItems || []).filter(
    (item) => activeType === 'all' || item.workType === activeType,
  )

  return (
    <main>
      <SiteHeader />
      <PageIntro
        eyebrow="Archiv"
        title="Interiéry, nábytek a objekty."
        intro="Výběr realizací, samostatných kusů a materiálových studií. Jeden průběžně rostoucí archiv."
      />
      <nav className="filter-row" aria-label="Filtrovat projekty">
        {filters.map((filter) => (
          <Link
            key={filter.value}
            href={filter.value === 'all' ? '/work' : `/work?type=${filter.value}`}
            aria-current={activeType === filter.value ? 'page' : undefined}
          >
            {filter.label}
          </Link>
        ))}
      </nav>
      <section className="section section--archive">
        {items.length ? (
          <div className="work-grid work-grid--archive">
            {items.map((item, index) => (
              <WorkCard key={item._id} item={item} priority={index === 0} />
            ))}
          </div>
        ) : (
          <p className="empty-state">V této kategorii zatím nic není.</p>
        )}
      </section>
      <SiteFooter />
    </main>
  )
}
