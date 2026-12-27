import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import CollectionPage from '@/components/CollectionPage'
import { BRAND_INFO } from '@/lib/brand-info'
import { getBrandCollections } from '@/lib/collections'
import { photoKey } from '@/lib/product-photos'
import { getProducts } from '@/lib/products'
import { pageMetadata } from '@/lib/seo'
import { getBrandLogos } from '@/lib/site-content'

export const revalidate = 604800 // a week, see lib/page-life.ts

type Props = { params: Promise<{ brand: string }> }

async function find(params: Props['params']) {
  const { brand } = await params
  return getBrandCollections(await getProducts()).find((item) => item.slug === brand)
}

export async function generateStaticParams() {
  return getBrandCollections(await getProducts()).map((item) => ({ brand: item.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const brand = await find(params)
  return brand ? pageMetadata({ title: brand.title, description: brand.description, path: brand.path }) : { title: 'Page not found', robots: { index: false } }
}

export default async function BrandPage({ params }: Props) {
  const brand = await find(params)
  if (!brand) notFound()
  const info = BRAND_INFO[brand.slug]
  const keys = [photoKey(brand.name), photoKey(info?.name || brand.name)]
  const logo = (await getBrandLogos()).find((item) => keys.includes(photoKey(item.search || item.name)) || keys.includes(photoKey(item.name)))
  const about = info && (
    <section aria-label={`About ${info.name}`} className="mt-7 flex max-w-4xl flex-col gap-5 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:gap-7 sm:p-6">
      {logo && <span className="flex h-24 w-36 shrink-0 items-center justify-center rounded-xl border border-border bg-white p-4"><img src={logo.logo_url} alt={`${info.name} logo`} className="max-h-full max-w-full object-contain" /></span>}
      <div>
        <h2 className="text-lg font-semibold">About {info.name}</h2>
        <p className="mt-1.5 leading-relaxed text-muted-foreground">{info.about}</p>
        <dl className="mt-4 flex flex-wrap gap-x-9 gap-y-3 text-sm">
          {[['From', info.country], ['Since', info.since], ['Best known for', info.knownFor]].filter(([, value]) => value).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{value}</dd></div>)}
        </dl>
      </div>
    </section>
  )
  return <CollectionPage name={brand.name} intro={brand.intro} path={brand.path} products={brand.products} parent={{ name: 'Brands', path: '/brands' }} about={about} />
}
