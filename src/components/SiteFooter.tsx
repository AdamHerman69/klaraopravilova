import Link from 'next/link'

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <p>Klára Opravilová</p>
      <p>Interior & object design</p>
      <Link href="/contact">Navázat spolupráci ↗</Link>
    </footer>
  )
}
