import Link from '@/components/AppLink'
import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import type { ReactNode } from 'react'
import { InstagramIcon, Logo, TikTokIcon, WhatsAppIcon } from '@/components/BrandIcons'
import { CartButton } from '@/components/CartButtons'
import AccountMenu from '@/components/AccountMenu'
import Rise from '@/components/Rise'
import { FestivalBar, FestivalGarland } from '@/components/FestivalDecor'
import NoticeBar from '@/components/NoticeBar'
import SearchForm from '@/components/SearchForm'
import SiteMenu from '@/components/SiteMenu'
import { getComingCamps } from '@/lib/camp-bookings'
import { campDates } from '@/lib/camp-dates'
import { canBook } from '@/lib/camps'
import { getFestival } from '@/lib/festival-store'
import { breadcrumbSchema } from '@/lib/seo'
import { getActiveNews, type NewsItem } from '@/lib/site-content'
import { siteConfig } from '@/lib/site-config'

export { default as SearchForm } from '@/components/SearchForm'

const NAV = [
  { href: '/shop/skin-care', label: 'Skin care' },
  { href: '/shop/sunscreen', label: 'Sunscreen' },
  { href: '/shop/face-wash-cleanser', label: 'Face wash' },
  { href: '/shop/moisturizer-cream', label: 'Moisturiser' },
  { href: '/shop/toner-face-mist', label: 'Toner' },
  { href: '/shop/serum', label: 'Serum' },
  { href: '/shop/lip-care', label: 'Lip care' },
  { href: '/shop/hair-care', label: 'Hair care' },
  { href: '/shop/baby-care', label: 'Baby care' },
  { href: '/brands', label: 'Brands' },
  { href: '/camps', label: 'Health camps' },
  { href: '/blog', label: 'Blog' },
]

/** The top line stays on the screen. The line below it (search on a phone, product types on a computer) scrolls away. */
function SiteHeader() {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur max-md:border-transparent">
        <div className="wrap flex h-16 items-center gap-4 lg:gap-8">
          <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="MedGlow Pharmacy home">
            <Logo />
          </Link>
          <SearchForm id="header-search" className="hidden min-w-0 flex-1 md:block" />
          <a href={siteConfig.map} target="_blank" rel="noopener noreferrer" className="hidden shrink-0 items-center gap-2 text-sm leading-tight hover:text-primary lg:flex"><MapPin className="size-5 shrink-0 text-primary" aria-hidden="true" /><span><span className="block font-semibold">Harsha Chowk, Dadhikot</span><span className="block text-muted-foreground">{siteConfig.hours.replace('Open every day, ', 'Every day, ')}</span></span></a>
          <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
            <SiteMenu />
            <AccountMenu />
            <CartButton />
          </div>
        </div>
      </header>
      <div className="border-b border-border bg-card">
        <div data-phone-search className="md:hidden"><SearchForm id="phone-search" className="wrap pb-3" /></div>
        <nav aria-label="Main" className="wrap hidden gap-6 overflow-x-auto whitespace-nowrap text-sm font-medium [scrollbar-width:none] md:flex xl:gap-8">
          {NAV.map((item) => <Link key={item.href} href={item.href} className="border-b-2 border-transparent py-3 transition-colors hover:border-primary hover:text-primary">{item.label}</Link>)}
        </nav>
      </div>
    </>
  )
}
function SiteFooter() {
  const social = 'flex size-11 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-white/20'
  return (
    <footer className="mt-auto overflow-clip bg-night pt-12 text-sm text-white/85 sm:pt-14">
      <div className="wrap grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.4fr]">
        <div>
          <Logo dark />
          <p className="mt-4 max-w-xs leading-relaxed">Skin care and baby care from your neighbourhood pharmacy in Dadhikot, Bhaktapur.</p>
          <div className="mt-5 flex gap-2 text-white">
            <a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="MedGlow on WhatsApp" className={social}><WhatsAppIcon /></a>
            <a href={siteConfig.instagram} target="_blank" rel="noopener noreferrer" aria-label="MedGlow on Instagram" className={social}><InstagramIcon /></a>
            <a href={siteConfig.tiktok} target="_blank" rel="noopener noreferrer" aria-label="MedGlow on TikTok" className={social}><TikTokIcon /></a>
          </div>
        </div>
        <nav aria-label="Shop">
          <h2 className="font-semibold text-white">Shop</h2>
          <ul className="mt-3 space-y-2.5">
            {[['/shop/sunscreen', 'Sunscreen'], ['/shop/face-wash-cleanser', 'Face wash'], ['/shop/moisturizer-cream', 'Moisturiser'], ['/shop/toner-face-mist', 'Toner'], ['/shop/serum', 'Serum'], ['/shop/lip-care', 'Lip care'], ['/shop/hair-care', 'Hair care'], ['/shop/baby-care', 'Baby care'], ['/brands', 'All brands']].map(([href, label]) => <li key={href}><Link href={href} className="hover:text-white hover:underline">{label}</Link></li>)}
          </ul>
        </nav>
        <nav aria-label="Help">
          <h2 className="font-semibold text-white">Help</h2>
          <ul className="mt-3 space-y-2.5">
            {[['/how-to-order', 'How to order'], ['/camps', 'Health camps'], ['/services', 'Our services'], ['/videos', 'Videos'], ['/contact', 'Contact'], ['/contact#complaint', 'Complaints'], ['/career', 'Career'], ['/blog', 'Blog'], ['/terms', 'Terms of service'], ['/privacy-policy', 'Privacy policy']].map(([href, label]) => <li key={href}>{href.includes('#') ? <a href={href} className="hover:text-white hover:underline">{label}</a> : <Link href={href} className="hover:text-white hover:underline">{label}</Link>}</li>)}
          </ul>
        </nav>
        <div>
          <h2 className="font-semibold text-white">Visit or call</h2>
          <address className="mt-3 space-y-2.5 not-italic">
            <a href={siteConfig.map} target="_blank" rel="noopener noreferrer" className="flex gap-2.5 hover:text-white"><MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{siteConfig.address}</a>
            <a href={`tel:${siteConfig.phone}`} className="flex gap-2.5 hover:text-white"><Phone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{siteConfig.phoneLabel}</a>
            <a href={`mailto:${siteConfig.email}`} className="flex gap-2.5 break-all hover:text-white"><Mail className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{siteConfig.email}</a>
            <p className="flex gap-2.5"><Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{siteConfig.hours}</p>
          </address>
        </div>
      </div>
      <div className="wrap mt-10 border-t border-white/20 pb-24 pt-6 text-xs leading-relaxed text-white/80 sm:pb-8">
        <p>Only skin care, hair care and baby care are sold online. Prescription medicines need a valid prescription and a visit to our counter.</p>
        <p className="mt-2">MedGlow Pharmacy, VAT number {siteConfig.vat}</p>
        <p className="mt-2">© {new Date().getFullYear()} MedGlow Pharmacy. Some product photos: Open Beauty Facts contributors, CC BY-SA 3.0.</p>
      </div>
    </footer>
  )
}

/** Same header, notice, footer and spacing on every customer page. */
export default async function SiteShell({ children }: { children: ReactNode }) {
  const [notices, camps, festival] = await Promise.all([getActiveNews(), getComingCamps(), getFestival()])
  // A camp with a date that has not passed is announced like a notice, until it is switched off in Admin -> Camps.
  const campNews = camps.filter((camp) => camp.popup && camp.date && canBook(camp)).slice(0, 3).map((camp): NewsItem => ({
    id: `camp-${camp.id}`, news_title: camp.title, headline: `${camp.title}: ${campDates(camp.date, camp.end)}`, picture_link: camp.picture || null,
    camp: { when: camp.when, place: camp.place, text: camp.text, href: `/camps?camp=${camp.id}` },
  }))
  const news = [...campNews, ...notices]
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="btn btn-primary sr-only z-50 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
      {festival && <FestivalBar festival={festival} />}
      <NoticeBar news={news} />
      <SiteHeader />
      {festival && <FestivalGarland theme={festival.theme} />}
      <main id="main" className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  )
}

export function Breadcrumbs({ steps }: { steps: { name: string; path?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {steps.map((step, index) => <li key={step.name} className="flex items-center gap-2">{index > 0 && <span aria-hidden="true">/</span>}{step.path ? <Link href={step.path} className="hover:text-primary hover:underline">{step.name}</Link> : <span aria-current="page" className="text-foreground">{step.name}</span>}</li>)}
      </ol>
    </nav>
  )
}

/** The top of every page below the home page: the path, one heading and one short text. */
export function PageHead({ name, path, title, text }: { name: string; path: string; title: string; text: string }) {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Home', path: '/' }, { name, path }])} />
      <Breadcrumbs steps={[{ name: 'Home', path: '/' }, { name }]} />
      <h1 className="display mt-5"><Rise text={title} /></h1>
      <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">{text}</p>
    </>
  )
}

export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}
