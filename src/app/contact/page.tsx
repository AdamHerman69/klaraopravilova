import {PageIntro} from '@/components/PageIntro'
import {SiteFooter} from '@/components/SiteFooter'
import {SiteHeader} from '@/components/SiteHeader'
import {sanityFetch} from '@/sanity/lib/fetch'
import {pageByKeyQuery, siteSettingsQuery} from '@/sanity/lib/queries'
import type {PageContent, SiteSettings} from '@/sanity/lib/types'

export default async function ContactPage() {
  const [page, settings] = await Promise.all([
    sanityFetch<PageContent>({
      query: pageByKeyQuery,
      params: {pageKey: 'contact', language: 'cs'},
    }),
    sanityFetch<SiteSettings>({
      query: siteSettingsQuery,
      params: {language: 'cs'},
    }),
  ])

  return (
    <main>
      <SiteHeader />
      <PageIntro
        eyebrow={page?.eyebrow || 'Contact'}
        title={page?.title || 'Pojďme něco vytvořit.'}
        intro={page?.intro || 'Pro nové projekty, spolupráce a další otázky napište e-mail.'}
      />
      <section className="contact-list">
        <a href={`mailto:${settings?.email || 'hello@example.com'}`}>
          {settings?.email || 'studio@klaraopravilova.cz'} ↗
        </a>
        {settings?.instagramUrl ? <a href={settings.instagramUrl}>Instagram</a> : null}
        {settings?.linkedinUrl ? <a href={settings.linkedinUrl}>LinkedIn</a> : null}
      </section>
      <SiteFooter />
    </main>
  )
}
