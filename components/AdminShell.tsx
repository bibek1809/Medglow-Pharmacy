'use client'

import Link from '@/components/AppLink'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarCheck, ChartColumn, ExternalLink, PartyPopper, House, LogOut, Megaphone, MessageSquare, Package, PenLine, ShoppingBag, ShoppingCart, Smartphone, Tag, Users, type LucideIcon } from 'lucide-react'
import { LogoMark } from '@/components/BrandIcons'

const NAV: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/admin', label: 'Today', icon: House },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/carts', label: 'Carts', icon: ShoppingCart },
  { href: '/admin/messages', label: 'Messages', icon: MessageSquare },
  { href: '/admin/camps', label: 'Camps', icon: CalendarCheck },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/notices', label: 'Notices', icon: Megaphone },
  { href: '/admin/festivals', label: 'Festivals', icon: PartyPopper },
  { href: '/admin/blog', label: 'Blog', icon: PenLine },
  { href: '/admin/brands', label: 'Brands', icon: Tag },
  { href: '/admin/reports', label: 'Reports', icon: ChartColumn },
  { href: '/admin/whatsapp', label: 'WhatsApp alerts', icon: Smartphone },
  { href: '/admin/team', label: 'Team', icon: Users },
]

export default function AdminShell({ email, children }: { email: string; children: ReactNode }) {
  const pathname = usePathname()
  const [leaving, setLeaving] = useState(false)

  // On a phone the menu is one long row: show the open page in it.
  const menu = useRef<HTMLElement>(null)
  useEffect(() => {
    const row = menu.current, link = row?.querySelector<HTMLElement>('[aria-current="page"]')
    if (row && link) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.clientWidth) / 2
  }, [pathname])

  // Keeps the login fresh while the page stays open on the counter.
  useEffect(() => {
    const timer = window.setInterval(() => { fetch('/api/admin/session', { cache: 'no-store' }).catch(() => undefined) }, 10 * 60_000)
    return () => window.clearInterval(timer)
  }, [])

  async function logout() {
    setLeaving(true)
    await fetch('/api/admin/session', { method: 'DELETE' }).catch(() => undefined)
    window.location.assign('/admin')
  }

  return (
    <div className="min-h-screen bg-muted lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="border-b border-border bg-card lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r print:hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 lg:px-5 lg:py-6">
          <Link href="/admin" className="flex items-center gap-2.5 font-bold"><LogoMark />MedGlow admin</Link>
          <button type="button" onClick={logout} disabled={leaving} className="btn btn-outline btn-small lg:hidden"><LogOut className="size-4" aria-hidden="true" />Log out</button>
        </div>
        <nav ref={menu} aria-label="Admin" className="relative flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] lg:flex-col lg:overflow-visible">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === '/admin' ? pathname === href : pathname?.startsWith(href)
            return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors ${active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}><Icon className="size-5" aria-hidden="true" />{label}</Link>
          })}
        </nav>
        <div className="mt-auto hidden space-y-3 border-t border-border p-5 text-sm lg:block">
          <a href="/" target="_blank" rel="noopener" className="flex items-center gap-2 font-medium hover:text-primary"><ExternalLink className="size-4" aria-hidden="true" />View website</a>
          <p className="truncate text-xs text-muted-foreground" title={email}>{email}</p>
          <button type="button" onClick={logout} disabled={leaving} className="btn btn-outline btn-small w-full"><LogOut className="size-4" aria-hidden="true" />Log out</button>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-7 sm:px-6 lg:px-10 lg:py-9"><div className="mx-auto max-w-5xl">{children}</div></main>
    </div>
  )
}

export function AdminHeading({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>{text && <p className="mt-1 text-muted-foreground">{text}</p>}</div>{children && <div className="flex flex-wrap gap-2 print:hidden">{children}</div>}</div>
}

export function AdminEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-input bg-card px-6 py-12 text-center text-muted-foreground">{children}</p>
}
