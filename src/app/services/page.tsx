import {PageIntro} from '@/components/PageIntro'
import {SiteFooter} from '@/components/SiteFooter'
import {SiteHeader} from '@/components/SiteHeader'
import {sanityFetch} from '@/sanity/lib/fetch'
import {pageByKeyQuery, servicesQuery} from '@/sanity/lib/queries'
import type {PageContent, Service} from '@/sanity/lib/types'

const fallbackServices: Service[] = [
  {
    _id: 'fallback-interior-service',
    title: 'Interior design',
    description: 'Návrh interiéru, koncept prostoru, materiály a spolupráce na realizaci.',
  },
  {
    _id: 'fallback-furniture-service',
    title: 'Furniture & objects',
    description: 'Autorské kusy, objekty a návrhy nábytku pro konkrétní prostor.',
  },
  {
    _id: 'fallback-art-direction-service',
    title: 'Creative direction',
    description: 'Vizuální směr, styling, materiálová atmosféra a prezentace projektu.',
  },
]

export default async function ServicesPage() {
  const [page, services] = await Promise.all([
    sanityFetch<PageContent>({
      query: pageByKeyQuery,
      params: {pageKey: 'services', language: 'cs'},
    }),
    sanityFetch<Service[]>({
      query: servicesQuery,
      params: {language: 'cs'},
    }),
  ])

  const serviceItems = services?.length ? services : fallbackServices

  return (
    <main>
      <SiteHeader />
      <PageIntro
        eyebrow={page?.eyebrow || 'Services'}
        title={page?.title || 'Služby a typy spolupráce'}
        intro={page?.intro || 'Přehled toho, s čím se na Kláru dá obrátit.'}
      />
      <section className="service-list">
        {serviceItems.map((service, index) => (
          <article key={service._id}>
            <span>{String(index + 1).padStart(2, '0')}</span>
            <h2>{service.title}</h2>
            {service.description ? <p>{service.description}</p> : null}
            {service.forWhom ? <small>{service.forWhom}</small> : null}
          </article>
        ))}
      </section>
      <SiteFooter />
    </main>
  )
}
