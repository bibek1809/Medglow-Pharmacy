import Link from 'next/link'
import ProductCardArt from '@/components/ProductCardArt'
import type { Product } from '@/lib/product-types'
import { formatNPR } from '@/lib/product-types'

/** Home page section with products that are in stock in the shop catalogue right now. */
export default function InStockProducts({ products, skinCount, babyCount }: { products: Product[]; skinCount: number; babyCount: number }) {
  if (!products.length) return null
  return (
    <section id="in-stock" className="border-t border-border bg-muted/50 py-16" aria-labelledby="in-stock-title">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="in-stock-title" className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">In stock at our store</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">Add products to your cart and send the order on WhatsApp. Our team confirms stock and delivery.</p>
          </div>
          <div className="flex flex-wrap gap-2 text-sm font-semibold">
            <Link href="/shop?dept=skincare" className="rounded-full border border-border bg-card px-4 py-2 hover:bg-muted">Skin care ({skinCount})</Link>
            <Link href="/shop?dept=baby-care" className="rounded-full border border-border bg-card px-4 py-2 hover:bg-muted">Baby care ({babyCount})</Link>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {products.map((product) => (
            <li key={product.id}>
              <Link href={`/products/${product.slug}`} className="block h-full overflow-hidden rounded-2xl border border-border bg-card transition hover:shadow-md">
                {product.image ? <img src={product.image} alt={product.name} loading="lazy" className="aspect-square w-full bg-white object-contain" /> : <ProductCardArt product={product} />}
                <div className="p-4">
                  <p className="text-xs text-muted-foreground">{product.brand || 'MedGlow selection'}</p>
                  <h3 className="mt-1 line-clamp-2 min-h-10 font-semibold leading-snug">{product.name}</h3>
                  <p className="mt-2 text-sm font-medium">{formatNPR(product.price, product.currency)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-8 text-center"><Link href="/shop" className="inline-flex rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">See all products</Link></div>
      </div>
    </section>
  )
}
