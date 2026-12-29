import Link from '@/components/AppLink'
import { PackDrawing } from '@/components/ProductCardArt'
import type { CardProduct } from '@/lib/product-types'

export type Ingredient = { name: string; use: string; query: string; count: number; photo: string; cut: boolean; drawing?: CardProduct }

/** Shop by ingredient: what it is, what people use it for, and one real product that has it. */
export default function IngredientShelf({ items }: { items: Ingredient[] }) {
  if (!items.length) return null
  return (
    <section className="border-t border-border py-12 sm:py-16" aria-labelledby="ingredient-title">
      <div className="wrap">
        <h2 id="ingredient-title" className="heading">Shop by ingredient</h2>
        <p className="mt-2 text-muted-foreground">Choose what your skin or hair needs.</p>
        <ul className="mt-7 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
          {items.map(({ name, use, query, count, photo, cut, drawing }) => (
            <li key={query}>
              <Link href={`/shop?q=${encodeURIComponent(query)}`} className="group relative flex h-full min-h-44 flex-col overflow-hidden rounded-2xl bg-muted p-4 transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:min-h-40 sm:flex-row sm:items-stretch sm:p-5">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold leading-tight text-primary sm:text-lg">{name}</span>
                  <span className="mt-1 text-sm leading-snug text-foreground/75">{use}</span>
                  <span className="mt-auto hidden pt-4 text-sm font-medium text-primary sm:block">{count} products</span>
                </span>
                <span className="mt-auto flex items-end justify-between gap-2 pt-3 sm:mt-0 sm:w-20 sm:shrink-0 sm:justify-end sm:pt-0">
                  <span className="text-sm shrink-0 whitespace-nowrap font-medium text-primary sm:hidden">{count} products</span>
                  {drawing && <PackDrawing product={drawing} className="h-20 w-auto max-w-[50%] sm:h-28 sm:max-w-full" />}
                  {photo && <img src={photo} alt="" width={120} height={120} loading="lazy" className={`h-20 w-auto min-w-0 max-w-[55%] origin-bottom object-contain object-bottom ${cut ? 'drop-shadow-[0_8px_8px_rgb(18_58_102/0.18)]' : 'mix-blend-multiply'} transition-transform duration-300 ease-out group-hover:scale-110 motion-reduce:transition-none sm:h-28 sm:max-w-full`} />}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
