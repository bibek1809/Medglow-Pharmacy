import Link from '@/components/AppLink'
import SiteShell, { Breadcrumbs, JsonLd } from '@/components/SiteShell'
import { BRAND_INFO } from '@/lib/brand-info'
import { getBrandCollections } from '@/lib/collections'
import { getProducts } from '@/lib/products'
import { breadcrumbSchema, pageMetadata } from '@/lib/seo'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Skin care and baby care brands in Nepal',
  description: 'CeraVe, Cetaphil, Minimalist, Dot & Key, Plum, Himalaya, Johnson’s and more at MedGlow Pharmacy in Dadhikot, Bhaktapur. See each brand with prices in Nepali rupees.',
  path: '/brands',
})

export default async function BrandsPage() {
  const brands = getBrandCollections(await getProducts()).sort((a, b) => a.name.localeCompare(b.name))
  const known = brands.filter((brand) => BRAND_INFO[brand.slug]).sort((a, b) => b.products.length - a.products.length)
  const letters = [...new Set(brands.map((brand) => brand.name[0].toUpperCase()))]
  return (
    <SiteShell>
      <JsonLd data={breadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'Brands', path: '/brands' }])} />
      <div className="wrap py-8 sm:py-12">
        <Breadcrumbs steps={[{ name: 'Home', path: '/' }, { name: 'Brands' }]} />
        <h1 className="mt-5 display">Our brands</h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">Choose a brand to see its products and prices. Looking for something else? Ask us on WhatsApp.</p>
        <div className="mt-8 divide-y divide-border border-t border-border">
          {letters.map((letter) => <section key={letter} aria-label={`Brands starting with ${letter}`} className="flex gap-5 py-4 sm:gap-8"><h2 className="w-6 pt-2 text-lg font-bold text-primary">{letter}</h2><ul className="flex flex-1 flex-wrap gap-2">{brands.filter((brand) => brand.name[0].toUpperCase() === letter).map((brand) => <li key={brand.slug}><Link href={brand.path} prefetch={false} className="chip">{brand.name}<span className="text-muted-foreground">{brand.products.length}</span></Link></li>)}</ul></section>)}
        </div>
        <h2 className="heading mt-14">Get to know the brands</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {known.map((brand) => {
            const info = BRAND_INFO[brand.slug]
            return <li key={brand.slug}><Link href={brand.path} prefetch={false} className="group flex h-full flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary"><span className="text-lg font-semibold group-hover:text-primary">{info.name}</span><span className="text-sm text-muted-foreground">{info.country}{info.since ? `, since ${info.since}` : ''}</span><span className="mt-3 leading-relaxed">{info.about}</span><span className="mt-auto pt-4 text-sm text-muted-foreground">{info.knownFor}</span></Link></li>
          })}
        </ul>
        <p className="mt-5 text-sm text-muted-foreground">Brand names belong to their owners.</p>
      </div>
    </SiteShell>
  )
}
