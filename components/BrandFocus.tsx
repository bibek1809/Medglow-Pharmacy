import { ArrowRight } from 'lucide-react'
import Link from '@/components/AppLink'
import Rise from '@/components/Rise'

export type FocusBrand = { name: string; path: string; logo: string; text: string; count: number; photos: { src: string; cut: boolean }[] }

/** The brands that the shop wants to show: a box with the logo and some products. It opens the page with all products of the brand. */
export default function BrandFocus({ brands }: { brands: FocusBrand[] }) {
  if (!brands.length) return null
  return (
    <section className="wrap pb-12 sm:pb-16" aria-labelledby="focus-title">
      <h2 id="focus-title" className="heading"><Rise scroll text="Brands to discover" /></h2>
      <ul className={`mt-7 grid gap-4 ${brands.length > 1 ? 'md:grid-cols-2' : ''} ${brands.length % 2 && brands.length > 1 ? 'md:[&>li:first-child]:col-span-2' : ''}`}>
        {brands.map((brand) => (
          <li key={brand.path}>
            <Link href={brand.path} className="group flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <span className="flex h-44 items-center justify-center gap-3 bg-secondary px-5 sm:h-52 sm:gap-6">
                {brand.photos.map(({ src, cut }) => <img key={src} src={src} alt="" loading="lazy" width={160} height={160} className={`min-w-0 max-w-[30%] flex-1 object-contain transition-transform duration-500 ease-out group-hover:-translate-y-1 ${cut ? 'max-h-[80%] drop-shadow-md' : 'aspect-square max-h-[72%] max-w-32 rounded-2xl bg-white p-2'}`} />)}
              </span>
              <span className="flex flex-1 items-center gap-5 p-5 sm:p-6">
                {brand.logo && <span className="flex h-14 w-24 shrink-0 items-center justify-center"><img src={brand.logo} alt="" loading="lazy" className="max-h-full max-w-full object-contain" /></span>}
                <span className="min-w-0 flex-1"><span className="block font-display text-xl font-semibold tracking-[-0.01em]">{brand.name}</span>{brand.text && <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">{brand.text}</span>}<span className="mt-3 flex items-center gap-2 text-sm font-semibold text-primary">See all {brand.count} products<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" /></span></span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
