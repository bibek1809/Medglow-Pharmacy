import Link from 'next/link'
import { ArrowRight, Clock, MapPin, Phone } from 'lucide-react'
import BabyPlay from '@/components/BabyPlay'
import ProductCard from '@/components/ProductCard'
import Rise from '@/components/Rise'
import RoutineStory, { type StoryStep } from '@/components/RoutineStory'
import SceneVideo from '@/components/SceneVideo'
import ShelfWalk from '@/components/ShelfWalk'
import SiteShell, { JsonLd } from '@/components/SiteShell'
import { getCamps } from '@/lib/camp-bookings'
import { campWhen } from '@/lib/camps'
import { getBrandCollections } from '@/lib/collections'
import { canOrder, toCard, type Product } from '@/lib/product-types'
import { getProducts } from '@/lib/products'
import { pageMetadata, pharmacySchema, websiteSchema } from '@/lib/seo'
import { getShelfBays } from '@/lib/shelf'
import { photoKey } from '@/lib/product-photos'
import { getBrandLogos } from '@/lib/site-content'
import { siteConfig } from '@/lib/site-config'

export const revalidate = 60

export const metadata = {
  ...pageMetadata({
    title: 'MedGlow Pharmacy Bhaktapur | Skin Care and Baby Care in Nepal',
    description: 'Shop sunscreen, face wash, serum, moisturiser and baby care with prices in Nepali rupees. Order on WhatsApp from MedGlow Pharmacy in Dadhikot, Bhaktapur.',
    path: '/',
  }),
  title: { absolute: 'MedGlow Pharmacy Bhaktapur | Skin Care and Baby Care in Nepal' },
}

// "find" picks the product photo that appears beside the words.
const NEEDS = [
  { href: '/shop?q=acne', label: 'Acne and pimples', hint: 'Salicylic acid, niacinamide', find: /cleanser|face wash|foaming/i },
  { href: '/shop/skin-lightening-de-pigmentation', label: 'Dark spots', hint: 'Azelaic acid, vitamin C', find: /azelaic/i },
  { href: '/shop/moisturizer-cream', label: 'Dry skin', hint: 'Creams and lotions', find: /lotion|moistur/i },
  { href: '/shop/sunscreen', label: 'Sun protection', hint: 'SPF for every skin type', find: /sunscreen|sun ?block|spf/i },
  { href: '/shop/lip-care', label: 'Lip care', hint: 'Balms for chapped lips', find: /lip/i },
  { href: '/shop/baby-care', label: 'Baby care', hint: 'Bath, diapers, oil', find: /baby/i },
]

/** Every part of the site has its own page. These links lead to the ones that are not in the header. */
const MORE = [
  { href: '/routine', title: 'Find my routine', text: 'Three questions, then a morning and night plan' },
  { href: '/videos', title: 'Videos', text: 'Our most watched skin care videos on TikTok' },
  { href: '/services', title: 'Services', text: 'Skin care guidance, blood samples and baby care' },
  { href: '/contact', title: 'Visit us', text: 'Directions, opening hours and messages' },
]

/** The scrolling story. Each step shows the first of its products that is in stock. */
const STORY: (Omit<StoryStep, 'pack'> & { slugs: string[] })[] = [
  { name: 'Start', title: 'Good skin is', gold: 'a daily habit', text: 'Four small steps, a few minutes each morning. Scroll to see them.', href: '/routine', link: 'Find my routine', slugs: [] },
  { name: 'Clean', title: 'Start with', gold: 'a gentle wash', text: 'Face wash lifts oil, sweat and dust. Massage it in softly, then rinse with cool water.', href: '/shop/face-wash-cleanser', link: 'See face wash', slugs: ['cerave-foaming-cleanser-473ml', 'cerave-hydrating-cleanser-473ml', 'cetaphil-gentle-cleanser-118ml', 'simple-refreshing-face-wash'] },
  { name: 'Treat', title: 'Then a few', gold: 'drops of serum', text: 'Choose one serum for one concern, such as dark spots. If it is new to you, start with every second day.', href: '/shop/serum', link: 'See serums', slugs: ['anua-azelaic-acid-serum', 'cosrx-6-peptide-skin-booster'] },
  { name: 'Moisturise', title: 'Keep the', gold: 'water in', text: 'A light layer of moisturiser keeps skin soft all day. Oily skin needs it too.', href: '/shop/moisturizer-cream', link: 'See moisturisers', slugs: ['cetaphil-moisturizer-lotion-236ml', 'cetaphil-moisturizer-lotion-118ml', 'simple-light-moisturizer', 'cerave-moisturizer-cream-56ml'] },
  { name: 'Protect', title: 'Last, every day,', gold: 'sunscreen', text: 'Put it on before you go out, also on cloudy days. Add more every two hours in the sun.', href: '/shop/sunscreen', link: 'See sunscreens', slugs: [] },
]

/** The baby care stickers. Four of these that are in stock are shown. */
const BABY = ['johnsons-baby-shampoo-200-ml', 'kodomo-baby-powder-50-gm', 'johnsons-baby-oil-100-ml', 'johnsons-baby-powder-100-g', 'johnsons-baby-shampoo-100-ml', 'johnsons-baby-oil-50-ml']

/** Products marked "Show on home page" come first, then products that have a photo. One brand does not fill the row. */
function pickFor(products: Product[], count: number) {
  const ranked = [...products].sort((a, b) => Number(b.featured || false) - Number(a.featured || false) || Number(Boolean(b.image)) - Number(Boolean(a.image)))
  const perBrand = new Map<string, number>()
  const first = ranked.filter((product) => {
    const used = perBrand.get(product.brand) || 0
    perBrand.set(product.brand, used + 1)
    return product.featured || used < 2
  })
  return [...new Set([...first, ...ranked])].slice(0, count)
}

export default async function HomePage() {
  const [products, logos, camps] = await Promise.all([getProducts(), getBrandLogos(), getCamps()])
  const inStock = products.filter(canOrder)
  const skin = pickFor(inStock.filter((product) => product.department !== 'baby-care'), 8)
  const brands = getBrandCollections(products)
  // Brands with a logo come first, then the biggest other brands by name.
  const brandOf = new Map(brands.map((brand) => [photoKey(brand.name), brand]))
  const withLogo = new Set(logos.flatMap((logo) => [photoKey(logo.name), photoKey(logo.search || logo.name)]))
  const brandTiles = [
    ...logos.map((logo) => {
      const word = logo.search || logo.name
      const brand = brandOf.get(photoKey(word))
      return { name: logo.search ? logo.name : brand?.name || logo.name, path: brand?.path || `/shop?q=${encodeURIComponent(word)}`, logo: logo.logo_url }
    }),
    ...brands.filter((brand) => !withLogo.has(photoKey(brand.name))).map((brand) => ({ name: brand.name, path: brand.path, logo: '' })),
  ].slice(0, Math.max(18, Math.min(logos.length, 36)))
  const photoOf = (find: RegExp) => [...inStock, ...products].find((product) => product.image && find.test(product.name))?.image
  const bays = getShelfBays(products)
  const packs = new Map(bays.flatMap((bay) => bay.rows.flat()).map((pack) => [pack.product.slug, pack]))
  const babyPacks = BABY.flatMap((slug) => packs.get(slug) || [])
  const story = STORY.map(({ slugs, ...step }) => ({ ...step, pack: slugs.flatMap((slug) => packs.get(slug) || [])[0] || null }))
  const needs = NEEDS.map((need) => ({ ...need, image: photoOf(need.find) }))

  return (
    <SiteShell>
      <JsonLd data={pharmacySchema} />
      <JsonLd data={websiteSchema} />

      <section className="overflow-clip bg-night pt-10 text-white sm:pt-14">
        <div className="wrap flex flex-col gap-7 pb-10 sm:pb-12 lg:flex-row lg:items-end lg:justify-between">
          <h1 className="display max-w-2xl"><Rise text="Skin care and baby care you can trust, in Bhaktapur" /></h1>
          <div className="max-w-sm lg:pb-1">
            <p className="leading-relaxed text-white/85">{products.length} products, honest advice, and home delivery all over Nepal.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/shop" className="btn btn-glow px-7">Shop products<ArrowRight className="size-4" aria-hidden="true" /></Link>
              <Link href="/routine" className="btn border-white/40 px-6 text-white hover:bg-white/10">Find my routine</Link>
            </div>
          </div>
        </div>
        <ShelfWalk bays={bays} />
      </section>

      <section className="wrap py-14 sm:py-20" aria-labelledby="needs-title">
        <h2 id="needs-title" className="heading"><Rise scroll text="What does your skin need?" /></h2>
        <ul className="mt-6 border-t border-border">
          {needs.map(({ href, label, hint, image }) => (
            <li key={href} className="reveal border-b border-border">
              <Link href={href} className="group flex items-center gap-5 py-3 transition-colors hover:text-primary sm:py-4">
                <span className="min-w-0 flex-1 font-display text-xl font-semibold leading-tight tracking-[-0.02em] transition-transform duration-300 group-hover:translate-x-2 sm:text-3xl">{label}</span>
                <span className="hidden text-right text-muted-foreground md:block">{hint}</span>
                {image && <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-white transition-transform duration-500 ease-out group-hover:-translate-x-4 group-hover:-rotate-12 group-hover:scale-[1.9] sm:size-16"><img src={image} alt="" width={96} height={96} loading="lazy" className="size-[70%] object-contain" /></span>}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <RoutineStory steps={story} />

      <section className="bg-muted py-14 sm:py-20" aria-labelledby="in-stock-title">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="in-stock-title" className="heading"><Rise scroll text="In stock now" /></h2>
            <Link href="/shop" className="text-link">See all {inStock.length} products</Link>
          </div>
          <ul className="uneven mt-9 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">{skin.map((product) => <li key={product.id} className="reveal"><ProductCard product={toCard(product)} /></li>)}</ul>
        </div>
      </section>

      <BabyPlay packs={babyPacks} />

      <section className="bg-night py-14 text-white sm:py-20" aria-labelledby="camps-title">
        <div className="wrap grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div>
            <h2 id="camps-title" className="heading"><Rise scroll text="Health camps in Dadhikot" /></h2>
            <p className="mt-3 max-w-sm leading-relaxed text-white/85">Book your place online. Our team confirms it on WhatsApp.</p>
          </div>
          <ul className="border-t border-white/25">
            {camps.map((camp) => (
              <li key={camp.id} className="border-b border-white/25">
                <Link href={`/camps?camp=${camp.id}`} className="group flex items-center gap-5 py-5 transition-colors hover:text-accent">
                  <span className="min-w-0 flex-1"><span className="block font-display text-xl font-semibold tracking-[-0.01em] sm:text-2xl">{camp.title}</span><span className="mt-1 block text-white/85">{campWhen(camp)}</span></span>
                  <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-accent">{camp.open ? 'Book' : 'See'}<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="py-14 sm:py-20" aria-labelledby="brands-title">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-4"><h2 id="brands-title" className="heading"><Rise scroll text="Shop by brand" /></h2><Link href="/brands" className="text-link">See all brands</Link></div>
          <ul className="mt-7 grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {brandTiles.map((brand) => (
              <li key={brand.name}>
                <Link href={brand.path} className="flex aspect-[4/3] items-center justify-center rounded-2xl border border-border bg-white p-4 text-center transition-colors hover:border-primary">
                  {brand.logo ? <img src={brand.logo} alt={`${brand.name} products`} loading="lazy" className="max-h-full max-w-full object-contain" /> : <span className="font-display font-semibold leading-tight tracking-[-0.02em] sm:text-xl">{brand.name}</span>}
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">Brand names and logos belong to their owners. Cetaphil and Dove logo files: Wikimedia Commons, CC BY-SA.</p>
        </div>
      </section>

      <section className="overflow-clip border-t border-border" aria-labelledby="store-title">
        <div className="wrap grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_30rem] lg:gap-20">
          <div>
            <h2 id="store-title" className="display"><Rise scroll text="Come and see us in Dadhikot" /></h2>
            <div className="mt-7 space-y-2 text-lg"><p className="flex gap-3"><MapPin className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />{siteConfig.address}</p><p className="flex gap-3"><Clock className="mt-1 size-5 shrink-0 text-primary" aria-hidden="true" />{siteConfig.hours}</p></div>
            <div className="mt-7 flex flex-wrap gap-3"><a href={siteConfig.map} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Get directions</a><a href={`tel:${siteConfig.phone}`} className="btn btn-outline"><Phone className="size-4" aria-hidden="true" />Call us</a></div>
          </div>
          <SceneVideo name="shop" width={720} height={720} label="3D animation of the MedGlow Pharmacy building in Harsha Chowk, moving from the street to the shop window" className="mx-auto aspect-square w-full max-w-md rounded-3xl lg:max-w-none" />
        </div>
      </section>

      <nav className="border-t border-border bg-muted py-10 sm:py-14" aria-label="More from MedGlow">
        <ul className="wrap grid gap-x-10 gap-y-2 sm:grid-cols-2 lg:grid-cols-4">
          {MORE.map(({ href, title, text }) => (
            <li key={href}>
              <Link href={href} className="group block py-3 transition-colors hover:text-primary">
                <span className="flex items-center gap-2 text-lg font-semibold">{title}<ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
                <span className="mt-1 block leading-relaxed text-muted-foreground">{text}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </SiteShell>
  )
}
