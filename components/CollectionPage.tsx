import Link from '@/components/AppLink'
import type { ReactNode } from 'react'
import ShopCatalogue from '@/components/ShopCatalogue'
import SiteShell, { Breadcrumbs, JsonLd } from '@/components/SiteShell'
import type { Collection } from '@/lib/collections'
import { formatNPR, toCard, type Product } from '@/lib/product-types'
import { breadcrumbSchema } from '@/lib/seo'
import { siteConfig } from '@/lib/site-config'

type Props = {
  name: string
  intro: string
  path: string
  products: Product[]
  parent?: { name: string; path: string }
  related?: Pick<Collection, 'name' | 'path' | 'products'>[]
  listAll?: boolean
  /** Shown between the introduction and the products. */
  about?: ReactNode
}

/** The layout shared by the shop, every product type page and every brand page. */
export default function CollectionPage({ name, intro, path, products, parent, related = [], listAll = true, about }: Props) {
  const steps = [{ name: 'Home', path: '/' }, ...(parent ? [parent] : []), { name, path }]
  const withPrice = products.filter((product) => product.price !== null)
  return (
    <SiteShell>
      <JsonLd data={breadcrumbSchema(steps)} />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'CollectionPage', name, url: `${siteConfig.url}${path}`, isPartOf: { '@id': `${siteConfig.url}/#website` }, mainEntity: { '@type': 'ItemList', numberOfItems: products.length, itemListElement: products.slice(0, 24).map((product, index) => ({ '@type': 'ListItem', position: index + 1, name: product.name, url: `${siteConfig.url}/products/${product.slug}` })) } }} />
      <div className="wrap py-8 sm:py-12">
        <Breadcrumbs steps={[...steps.slice(0, -1), { name }]} />
        <h1 className="mt-5 display">{name}</h1>
        <p className="mt-3 max-w-2xl leading-relaxed text-muted-foreground">{intro}</p>
        {about}
        {related.length > 0 && <nav aria-label="Product types" className="-mx-4 mt-6 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">{related.map((item) => <Link key={item.path} href={item.path} className="chip shrink-0">{item.name}<span className="text-muted-foreground">{item.products.length}</span></Link>)}</nav>}
        <div className="mt-8"><ShopCatalogue products={products.map(toCard)} /></div>
        {listAll && withPrice.length > 24 && (
          <details className="mt-14 border-t border-border pt-6">
            <summary className="font-semibold">Full price list: {name}</summary>
            <ul className="mt-5 grid gap-x-10 gap-y-2 text-sm sm:grid-cols-2">{withPrice.map((product) => <li key={product.id} className="flex justify-between gap-4 border-b border-border pb-2"><Link href={`/products/${product.slug}`} prefetch={false} className="hover:text-primary hover:underline">{product.name}</Link><span className="shrink-0 text-muted-foreground">{formatNPR(product.price, product.currency)}</span></li>)}</ul>
          </details>
        )}
      </div>
    </SiteShell>
  )
}
