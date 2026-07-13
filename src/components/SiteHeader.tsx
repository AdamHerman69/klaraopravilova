import Link from 'next/link'

const navItems = [
  {href: '/work', label: 'Práce'},
  {href: '/about', label: 'Studio'},
  {href: '/services', label: 'Služby'},
  {href: '/contact', label: 'Kontakt'},
]

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link href="/" className="site-logo" aria-label="Klára Opravilová, úvodní stránka">
        <span>Klára</span>
        <span>Opravilová</span>
      </Link>
      <nav className="site-nav" aria-label="Hlavní navigace">
        {navItems.map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  )
}
