import Image from 'next/image'
import {notFound} from 'next/navigation'

import {getWorkTypeLabel} from '@/components/WorkCard'
import {SiteFooter} from '@/components/SiteFooter'
import {SiteHeader} from '@/components/SiteHeader'
import {sanityFetch} from '@/sanity/lib/fetch'
import {urlFor} from '@/sanity/lib/image'
import {workItemBySlugQuery} from '@/sanity/lib/queries'
import type {WorkItem} from '@/sanity/lib/types'

export default async function WorkDetailPage({params}: PageProps<'/work/[slug]'>) {
  const {slug} = await params
  const workItem = await sanityFetch<WorkItem>({
    query: workItemBySlugQuery,
    params: {slug, language: 'cs'},
  })

  if (!workItem) notFound()

  const heroUrl = workItem.heroImage
    ? urlFor(workItem.heroImage).width(2200).height(1400).fit('crop').url()
    : undefined

  return (
    <main>
      <SiteHeader />
      <article className="detail">
        <header className="detail__header">
          <p className="eyebrow">{getWorkTypeLabel(workItem.workType)} / {workItem.year || '—'}</p>
          <h1>{workItem.title}</h1>
          {workItem.shortDescription ? <p>{workItem.shortDescription}</p> : null}
        </header>

        <div className="detail__hero">
          {heroUrl ? (
            <Image src={heroUrl} alt={workItem.heroImage?.alt || workItem.title || ''} fill priority sizes="100vw" />
          ) : null}
        </div>

        <section className="detail__body">
          <div className="detail__facts">
            {workItem.location ? <p><span>Místo</span>{workItem.location}</p> : null}
            {workItem.materials?.length ? <p><span>Materiály</span>{workItem.materials.join(', ')}</p> : null}
            {workItem.dimensions ? <p><span>Rozměry</span>{workItem.dimensions}</p> : null}
            {workItem.role ? <p><span>Rozsah</span>{workItem.role}</p> : null}
          </div>
          {workItem.body ? <p className="detail__text">{workItem.body}</p> : null}
        </section>

        {workItem.gallery?.length ? (
          <section className="detail__gallery">
            {workItem.gallery.map((image, index) => (
              <figure key={image.asset?._ref || index}>
                <Image
                  src={urlFor(image).width(1600).height(index % 2 ? 1200 : 1900).fit('crop').url()}
                  alt={image.alt || ''}
                  fill
                  sizes="(max-width: 800px) 100vw, 50vw"
                />
                {image.caption ? <figcaption>{image.caption}</figcaption> : null}
              </figure>
            ))}
          </section>
        ) : null}
      </article>
      <SiteFooter />
    </main>
  )
}
