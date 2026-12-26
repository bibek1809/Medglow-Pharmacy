import Link from '@/components/AppLink'
import { AddToCart } from '@/components/CartButtons'
import Price from '@/components/Price'
import ProductPhoto from '@/components/ProductPhoto'
import { departmentLabel, type CardProduct } from '@/lib/product-types'

/** The one product card used on the home page, in the shop and under "You may also like". */
export default function ProductCard({ product, eager = false }: { product: CardProduct; eager?: boolean }) {
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-primary/10">
      <Link href={`/products/${product.slug}`} prefetch={false} className="flex flex-1 flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
        <div className="aspect-square overflow-hidden border-b border-border bg-white">
          <ProductPhoto product={product} alt={product.name} size={400} eager={eager} className="size-full object-contain p-3 transition-transform duration-500 ease-out group-hover:-rotate-3 group-hover:scale-110" />
        </div>
        <div className="flex flex-1 flex-col p-3.5 pb-2 sm:p-4 sm:pb-2">
          <p className="truncate text-xs text-muted-foreground">{product.brand || departmentLabel(product.department)}</p>
          <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug sm:text-base">{product.name}</h3>
          <p className="mt-auto pt-2 font-semibold text-primary"><Price product={product} /></p>
        </div>
      </Link>
      <div className="p-3.5 pt-1 sm:p-4 sm:pt-1"><AddToCart product={product} /></div>
    </article>
  )
}
