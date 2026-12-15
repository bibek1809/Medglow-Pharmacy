import { Baby, Droplets, Sparkles, SprayCan, Sun, type LucideIcon } from 'lucide-react'
import type { Product } from '@/lib/product-types'

type Art = Pick<Product, 'department' | 'category' | 'name' | 'brand'>

function iconFor(product: Art): LucideIcon {
  const words = `${product.category} ${product.name}`.toLowerCase()
  if (product.department === 'baby-care') return Baby
  if (/sun|spf/.test(words)) return Sun
  if (/wash|cleans|soap|shampoo|scrub/.test(words)) return Droplets
  if (/serum|toner|mist|spray|essence/.test(words)) return SprayCan
  return Sparkles
}

/** Shown when a product has no photo. It is clearly a label, not a picture of the pack. */
export default function ProductCardArt({ product, large = false }: { product: Art; large?: boolean }) {
  const Icon = iconFor(product)
  return (
    <div className="flex aspect-square size-full flex-col items-center justify-center gap-2.5 bg-secondary p-4 text-center text-secondary-foreground">
      <span className={`flex items-center justify-center rounded-full bg-card text-primary ${large ? 'size-24' : 'size-14'}`}><Icon aria-hidden="true" strokeWidth={1.5} className={large ? 'size-11' : 'size-7'} /></span>
      {product.brand && <span className={`line-clamp-2 font-semibold ${large ? 'text-xl' : 'text-sm'}`}>{product.brand}</span>}
      <span className={`opacity-75 ${large ? 'text-sm' : 'text-[11px]'}`}>Photo coming soon</span>
    </div>
  )
}
