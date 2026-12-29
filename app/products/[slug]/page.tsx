import type { Metadata } from 'next'
import Link from '@/components/AppLink'
import { notFound } from 'next/navigation'
import { MapPin, ShieldCheck, Truck } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { AddToCart } from '@/components/CartButtons'
import Price from '@/components/Price'
import ProductCard from '@/components/ProductCard'
import ProductPhoto from '@/components/ProductPhoto'
import SiteShell, { Breadcrumbs, JsonLd } from '@/components/SiteShell'
import { collectionPathFor, getBrandCollections, slugify } from '@/lib/collections'
import { canOrder, formatNPR, toCard, type Product } from '@/lib/product-types'
import { detailLines } from '@/lib/pack-details'
import { namePage } from '@/lib/page-life'
import { getProductBySlug, getProducts } from '@/lib/products'
import { brandName, typeName } from '@/lib/refresh-website'
import { breadcrumbSchema, pageMetadata } from '@/lib/seo'
import { siteConfig } from '@/lib/site-config'

export const revalidate = 604800 // a week, see lib/page-life.ts

type Props = { params: Promise<{ slug: string }> }

// Product pages are built when somebody first opens them, then kept ready for everyone else.
export function generateStaticParams() {
  return []
}

function schemaPrice(product: Product) {
  return { '@type': 'Offer', url: `${siteConfig.url}/products/${product.slug}`, priceCurrency: product.currency, price: product.price, itemCondition: 'https://schema.org/NewCondition', availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', seller: { '@id': `${siteConfig.url}/#pharmacy` } }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) return { title: 'Product not found', robots: { index: false } }
  return pageMetadata({
    title: `${product.name} price in Nepal`,
    description: `${product.name}${product.price !== null ? ` for ${formatNPR(product.price, product.currency)}` : ''} at MedGlow Pharmacy, Bhaktapur. ${product.description}`,
    path: `/products/${product.slug}`,
    image: product.image || undefined,
  })
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params
  const products = await getProducts()
  const product = products.find((item) => item.slug === slug)
  if (!product) notFound()
  await namePage([typeName(product.category), ...(product.brand ? [brandName(product.brand)] : [])])

  const type = collectionPathFor(product)
  const brandPath = getBrandCollections(products).find((brand) => brand.slug === slugify(product.brand))?.path
  const steps = [{ name: 'Home', path: '/' }, { name: 'Shop', path: '/shop' }, type, { name: product.name, path: `/products/${product.slug}` }]
  const related = products
    .filter((item) => item.id !== product.id && canOrder(item) && item.department === product.department && (item.category === product.category || (product.brand && item.brand === product.brand)))
    .sort((a, b) => Number(b.category === product.category) - Number(a.category === product.category) || Number(Boolean(b.image)) - Number(Boolean(a.image)))
    .slice(0, 4)
  const question = encodeURIComponent(`Namaste MedGlow Pharmacy, I would like to ask about ${product.name} (${formatNPR(product.price, product.currency)}). ${siteConfig.url}/products/${product.slug}`)
  const facts = [['Brand', product.brand], ['Size', product.size], ['Type', product.category], ['Key ingredients', product.keyIngredients], ...detailLines(product.details)].filter(([, value]) => value)

  return (
    <SiteShell>
      <JsonLd data={breadcrumbSchema(steps)} />
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.name,
        description: product.description || product.name,
        sku: product.slug,
        url: `${siteConfig.url}/products/${product.slug}`,
        category: type.name,
        ...(product.image ? { image: [new URL(product.image, siteConfig.url).toString()] } : {}),
        ...(product.brand ? { brand: { '@type': 'Brand', name: product.brand } } : {}),
        ...(product.details?.maker ? { manufacturer: { '@type': 'Organization', name: product.details.maker } } : {}),
        ...(product.details?.country ? { countryOfOrigin: { '@type': 'Country', name: product.details.country } } : {}),
        ...(product.price !== null ? { offers: schemaPrice(product) } : {}),
      }} />
      <div className="wrap py-8 sm:py-12">
        <Breadcrumbs steps={[...steps.slice(0, -1), { name: product.name }]} />
        <article className="mt-6 grid gap-8 md:grid-cols-2 md:gap-12">
          <div>
            <div className="overflow-hidden rounded-3xl border border-border bg-white">
              <ProductPhoto product={toCard(product)} alt={`${product.name} pack`} size={800} large className="aspect-square w-full object-contain p-6" />
            </div>
            {product.image && product.imageSource && <p className="mt-2 text-xs text-muted-foreground">Photo: <a href={product.imageSource} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Open Beauty Facts</a> contributors, CC BY-SA 3.0. The pack and size may look different.</p>}
          </div>
          <div>
            {product.brand && <p className="font-medium text-primary">{brandPath ? <Link href={brandPath} className="hover:underline">{product.brand}</Link> : product.brand}</p>}
            <h1 className="mt-1 font-display text-2xl font-semibold leading-tight tracking-[-0.02em] text-balance sm:text-3xl">{product.name}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-3"><p className="text-2xl font-semibold"><Price product={product} large /></p><span className={`rounded-full px-3 py-1 text-sm font-medium ${product.inStock ? 'bg-secondary text-secondary-foreground' : 'bg-red-50 text-red-800'}`}>{product.inStock ? 'In stock' : 'Out of stock'}</span></div>
            {product.description && <p className="mt-5 leading-relaxed text-muted-foreground">{product.description}</p>}
            <div className="mt-7 flex flex-wrap gap-3">
              <AddToCart product={toCard(product)} large />
              <a href={`${siteConfig.whatsapp}?text=${question}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><WhatsAppIcon className="size-4 text-primary" />Ask about this</a>
            </div>
            {facts.length > 0 && <dl className="mt-8 divide-y divide-border border-y border-border text-sm">{facts.map(([label, value], place) => <div key={place} className="grid grid-cols-[8rem_1fr] gap-4 py-3"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words font-medium">{value}</dd></div>)}</dl>}
            {product.howToUse && <section className="mt-7"><h2 className="font-semibold">How to use</h2><p className="mt-1.5 leading-relaxed text-muted-foreground">{product.howToUse}</p></section>}
            {product.details?.warnings && <section className="mt-7"><h2 className="font-semibold">Warnings</h2><p className="mt-1.5 break-words leading-relaxed text-muted-foreground">{product.details.warnings}</p></section>}
            <ul className="mt-7 space-y-3 rounded-2xl bg-muted p-5 text-sm">
              <li className="flex gap-3"><Truck className="size-5 shrink-0 text-primary" aria-hidden="true" />You see the delivery charge at checkout, or we tell you by phone before you pay.</li>
              <li className="flex gap-3"><MapPin className="size-5 shrink-0 text-primary" aria-hidden="true" />Or pick it up at {siteConfig.address}.</li>
              <li className="flex gap-3"><ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden="true" />Read the pack first. Ask our pharmacist if you have an allergy, or are pregnant or breastfeeding.</li>
            </ul>
          </div>
        </article>
        {related.length > 0 && <section className="mt-16" aria-labelledby="related-title"><div className="flex flex-wrap items-end justify-between gap-4"><h2 id="related-title" className="heading">You may also like</h2><Link href={type.path} className="text-link">See all {type.name.toLowerCase()}</Link></div><ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">{related.map((item) => <li key={item.id}><ProductCard product={toCard(item)} /></li>)}</ul></section>}
      </div>
    </SiteShell>
  )
}
