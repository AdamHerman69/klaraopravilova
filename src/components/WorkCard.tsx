import Image from 'next/image'
import Link from 'next/link'

import {urlFor} from '@/sanity/lib/image'
import type {WorkItem} from '@/sanity/lib/types'

const typeLabels: Record<string, string> = {
  interior: 'Interior',
  furniture: 'Furniture',
  glass: 'Glass',
  object: 'Object',
  research: 'Research',
}

export function getWorkTypeLabel(type?: string) {
  return type ? typeLabels[type] || type : 'Work'
}

type WorkCardProps = {
  item: WorkItem
  priority?: boolean
}

export function WorkCard({item, priority = false}: WorkCardProps) {
  const imageUrl = item.heroImage
    ? urlFor(item.heroImage).width(900).height(1100).fit('crop').url()
    : undefined

  return (
    <Link href={`/work/${item.slug}`} className="work-card">
      <div className="work-card__media">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={item.heroImage?.alt || item.title || ''}
            fill
            priority={priority}
            sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 33vw"
          />
        ) : null}
        {!imageUrl ? <span>{getWorkTypeLabel(item.workType)}</span> : null}
        <span className="work-card__index" aria-hidden="true">↗</span>
      </div>
      <div className="work-card__meta">
        <h2>{item.title || 'Bez názvu'}</h2>
        <p>{getWorkTypeLabel(item.workType)}</p>
        <p>{item.year || '—'}</p>
      </div>
    </Link>
  )
}
