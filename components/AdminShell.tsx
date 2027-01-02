'use client'

import Link from '@/components/AppLink'
import { useLinkStatus } from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { BellRing, BadgeCheck, CalendarCheck, CalendarHeart, CalendarRange, ChartColumn, Clock, ExternalLink, Gauge, IdCard, LoaderCircle, PartyPopper, House, LogOut, Megaphone, MessageSquare, Package, PenLine, ShoppingBag, ShoppingCart, Tag, Truck, Users, type LucideIcon } from 'lucide-react'
import { LogoMark } from '@/components/BrandIcons'
import PhoneAsk from '@/components/PhoneAsk'
import { forgetPhone } from '@/lib/phone-alerts'

export type MenuItem = { href: string; label: string; icon: LucideIcon; adminOnly?: boolean; superOnly?: boolean; count?: number }

// The portal has two sections. Website: orders and everything on the website. HRIS: staff, schedule, leave and attendance.
const WEBSITE: MenuItem[] = [
  { href: '/admin', label: 'Today', icon: House },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingBag },
  { href: '/admin/delivery', label: 'Delivery places', icon: Truck },
  { href: '/admin/carts', label: 'Carts', icon: ShoppingCart },
  { href: '/admin/messages', label: 'Messages', icon: MessageSquare },
  { href: '/admin/camps', label: 'Camps', icon: CalendarCheck },
  { href: '/admin/products', label: 'Products', icon: Package },
  { href: '/admin/notices', label: 'Notices', icon: Megaphone },
  { href: '/admin/festivals', label: 'Festivals', icon: PartyPopper },
  { href: '/admin/blog', label: 'Blog', icon: PenLine },
  { href: '/admin/brands', label: 'Brands', icon: Tag },
  { href: '/admin/reports', label: 'Reports', icon: ChartColumn },
  { href: '/admin/numbers', label: 'Website numbers', icon: Gauge, adminOnly: true, superOnly: true },
]
const HRIS: MenuItem[] = [
  { href: '/admin/staff', label: 'कर्मचारी', icon: IdCard },
  { href: '/admin/schedule', label: 'तालिका', icon: CalendarRange },
  { href: '/admin/wishes', label: 'कर्मचारीका इच्छा', icon: CalendarHeart },
  { href: '/admin/approvals', label: 'छुट्टी र चेक इन', icon: BadgeCheck },
  { href: '/admin/attendance', label: 'हाजिरी', icon: Clock },
  { href: '/admin/notifications', label: 'सूचना', icon: BellRing },
  { href: '/admin/team', label: 'प्रयोगकर्ता र अधिकार', icon: Users },
]
const isOpen = (pathname: string, href: string) => ['/admin', '/staff'].includes(href) ? pathname === href : pathname === href || pathname.startsWith(`${href}/`)

const EditContext = createContext(true)
const DetailsContext = createContext(false)
/** True for part-time employees on the Products page: they change photos and details, but not prices. */
export const useOnlyDetails = () => useContext(DetailsContext)
/** False for employees in the website section: they look, admins change. The server checks it again. */
export const useCanEdit = () => useContext(EditContext)

export default function AdminShell({ email, admin, superAdmin = false, partTime = false, staff = false, children }: { email: string; admin: boolean; superAdmin?: boolean; partTime?: boolean; staff?: boolean; children: ReactNode }) {
  const pathname = usePathname() || ''
  const hris = HRIS.some((item) => isOpen(pathname, item.href))
  const adminPage = hris || pathname.startsWith('/admin/numbers')
  const details = partTime && isOpen(pathname, '/admin/products'), delivery = isOpen(pathname, '/admin/delivery'), canEdit = admin || details || delivery
  const items = hris ? [...(staff ? [{ href: '/staff', label: 'मेरो पृष्ठ', icon: House }] : []), ...HRIS] : WEBSITE.filter((item) => (admin || !item.adminOnly) && (superAdmin || !item.superOnly))

  return (
    <TeamFrame section={hris ? 'hris' : 'website'} hrisHome={admin ? '/admin/staff' : '/staff'} items={items} email={email}>
      {!admin && adminPage
        ? <><AdminHeading title="Only for admins" text="You cannot open this page." /><a href="/staff" className="btn btn-primary">My staff page</a></>
        : <DetailsContext.Provider value={details}><EditContext.Provider value={canEdit}><div data-view-only={canEdit ? undefined : ''}>{!admin && <p className="mb-5 rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground print:hidden">{delivery ? 'Everybody in the team can add places and delivery charges here. Customers see a change at once, and your name stays with it.' : details ? 'You can add photos and change product details here. Please use only photos that you took yourself or that the shop may use. Prices, new products and deleting are for an admin.' : isOpen(pathname, '/admin/products') ? 'You can add the maker, distributor, expiry date and other details of every product: press “Pack details”. Everything else only an admin can change.' : isOpen(pathname, '/admin/orders') ? 'Accept an order and move it step by step, or add an order from social media or the phone. Your name stays with every step. Only an admin can cancel or delete an order.' : 'You can look at everything here. Only an admin can change it.'}</p>}{children}</div></EditContext.Provider></DetailsContext.Provider>}
    </TeamFrame>
  )
}

/** Turns into a turning ring at once after a tap, until the page is there. */
function MenuIcon({ icon: Icon }: { icon: LucideIcon }) {
  const { pending } = useLinkStatus()
  return pending ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <Icon className="size-5" aria-hidden="true" />
}

/** The frame of both sections: the switch between them, the menu of the open one, and the way out. */
export function TeamFrame({ section, hrisHome, items, email, children }: { section: 'website' | 'hris'; hrisHome: string; items: MenuItem[]; email: string; children: ReactNode }) {
  const pathname = usePathname() || ''
  const [leaving, setLeaving] = useState(false)

  // On a phone the menu is one long row: show the open page in it.
  const menu = useRef<HTMLElement>(null)
  useEffect(() => {
    const row = menu.current, link = row?.querySelector<HTMLElement>('[aria-current="page"]')
    if (row && link) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.clientWidth) / 2
  }, [pathname, items.length])

  // Keeps the login fresh while the page stays open on the counter.
  useEffect(() => {
    const timer = window.setInterval(() => { fetch('/api/admin/session', { cache: 'no-store' }).catch(() => undefined) }, 10 * 60_000)
    return () => window.clearInterval(timer)
  }, [])

  // A notification was tapped while this page is open on the phone.
  const router = useRouter()
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const go = (event: MessageEvent) => {
      const url = event.data?.open
      if (typeof url !== 'string' || !/^\/(staff|admin)(\/|\?|$)/.test(url)) return
      router.push(url); window.setTimeout(() => window.dispatchEvent(new Event('medglow-open')), 400)
    }
    navigator.serviceWorker.addEventListener('message', go)
    return () => navigator.serviceWorker.removeEventListener('message', go)
  }, [router])

  async function logout() {
    setLeaving(true)
    await forgetPhone()
    const gone = await fetch('/api/admin/session', { method: 'DELETE', signal: AbortSignal.timeout(15_000) }).then((response) => response.ok, () => false)
    if (!gone) { setLeaving(false); window.alert('You are still logged in. Please check your internet and try again.'); return }
    window.location.assign(pathname.startsWith('/staff') ? '/staff' : '/admin')
  }
  const sections = [{ id: 'hris', href: hrisHome, label: 'HRIS' }, { id: 'website', href: '/admin', label: 'Website' }]

  return (
    <div lang={section === 'hris' ? 'ne' : undefined} className="min-h-screen bg-muted lg:grid lg:grid-cols-[15rem_1fr] print:block">
      <aside className="border-b border-border bg-card lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r print:hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3 lg:px-5 lg:py-6">
          <Link href={section === 'hris' ? hrisHome : '/admin'} className="flex items-center gap-2.5 font-bold"><LogoMark />MedGlow team</Link>
          <div className="flex gap-2 lg:hidden">
            <a href="/" target="_blank" rel="noopener" aria-label="Open the shop website" className="btn btn-outline btn-small"><ExternalLink className="size-4" aria-hidden="true" /></a>
            <button type="button" onClick={logout} disabled={leaving} className="btn btn-outline btn-small whitespace-nowrap"><LogOut className="size-4" aria-hidden="true" />{section === 'hris' ? 'लग आउट' : leaving ? 'Leaving…' : 'Log out'}</button>
          </div>
        </div>
        <nav aria-label="Sections" className="mx-4 mb-3 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
          {sections.map(({ id, href, label }) => <Link key={id} href={href} aria-current={section === id ? 'true' : undefined} className={`flex min-h-10 items-center justify-center rounded-lg text-sm font-semibold transition-colors ${section === id ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{label}</Link>)}
        </nav>
        <nav ref={menu} aria-label={section === 'hris' ? 'HRIS' : 'Website'} className="relative flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {items.map(({ href, label, icon: Icon, count }) => {
            const active = isOpen(pathname, href)
            return <Link key={href} href={href} aria-current={active ? 'page' : undefined} className={`flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors ${active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}><MenuIcon icon={Icon} />{label}{!!count && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">{count}</span>}</Link>
          })}
        </nav>
        <div className="mt-auto hidden space-y-3 border-t border-border p-5 text-sm lg:block">
          <a href="/" target="_blank" rel="noopener" className="flex items-center gap-2 font-medium hover:text-primary"><ExternalLink className="size-4" aria-hidden="true" />{section === 'hris' ? 'पसलको वेबसाइट खोल्नुहोस्' : 'Open the shop website'}</a>
          <p className="truncate text-xs text-muted-foreground" title={email}>{email}</p>
          <button type="button" onClick={logout} disabled={leaving} className="btn btn-outline btn-small w-full"><LogOut className="size-4" aria-hidden="true" />{section === 'hris' ? 'लग आउट' : 'Log out'}</button>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-7 sm:px-6 lg:px-10 lg:py-9 print:p-0"><div className="mx-auto max-w-5xl">{children}</div></main>
      <PhoneAsk />
    </div>
  )
}

export function AdminHeading({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>{text && <p className="mt-1 text-muted-foreground">{text}</p>}</div>{children && <div className="flex flex-wrap gap-2 print:hidden">{children}</div>}</div>
}

export function AdminEmpty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-input bg-card px-6 py-12 text-center text-muted-foreground">{children}</p>
}
