import { Baby, Droplets, Sparkles, SprayCan, Sun, type LucideIcon } from 'lucide-react'
import type { Product } from '@/lib/product-types'

type Look = { icon: LucideIcon; card: string; chip: string }

function lookFor(product: Pick<Product, 'department' | 'category' | 'name'>): Look {
  const words = `${product.category} ${product.name}`.toLowerCase()
  if (product.department === 'baby-care') return { icon: Baby, card: 'bg-sky-50 text-sky-950', chip: 'bg-sky-100 text-sky-700' }
  if (/sun|spf/.test(words)) return { icon: Sun, card: 'bg-amber-50 text-amber-950', chip: 'bg-amber-100 text-amber-700' }
  if (/wash|cleans|soap|shampoo|scrub/.test(words)) return { icon: Droplets, card: 'bg-teal-50 text-teal-950', chip: 'bg-teal-100 text-teal-700' }
  if (/serum|toner|mist|spray|essence/.test(words)) return { icon: SprayCan, card: 'bg-violet-50 text-violet-950', chip: 'bg-violet-100 text-violet-700' }
  return { icon: Sparkles, card: 'bg-rose-50 text-rose-950', chip: 'bg-rose-100 text-rose-700' }
}

/** Shown when a product has no photo. It is clearly a label, not a picture of the pack. */
export default function ProductCardArt({ product, large = false }: { product: Product; large?: boolean }) {
  const look = lookFor(product)
  const Icon = look.icon
  return (
    <div className={`flex aspect-square size-full flex-col items-center justify-center gap-2 p-4 text-center ${look.card}`}>
      <span className={`flex items-center justify-center rounded-full ${look.chip} ${large ? 'size-20' : 'size-12'}`}><Icon aria-hidden="true" className={large ? 'size-10' : 'size-6'} /></span>
      {product.brand && <span className={`font-semibold uppercase tracking-wider ${large ? 'text-sm' : 'text-[11px]'}`}>{product.brand}</span>}
      <span className={`line-clamp-3 font-medium leading-snug ${large ? 'text-xl' : 'text-sm'}`}>{product.name}</span>
      <span className={`opacity-70 ${large ? 'text-sm' : 'text-[11px]'}`}>Photo coming soon</span>
    </div>
  )
}
