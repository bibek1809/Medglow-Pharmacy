import Link from '@/components/AppLink'
import { ArrowRight, CalendarHeart, Clock, MapPin, Package, Phone, ShoppingBag, Sparkles } from 'lucide-react'
import BabyPlay from '@/components/BabyPlay'
import BrandFocus from '@/components/BrandFocus'
import { FestivalFall } from '@/components/FestivalDecor'
import IngredientShelf from '@/components/IngredientShelf'
import OurPromise from '@/components/OurPromise'
import WaveEdge from '@/components/WaveEdge'
import { PackDrawing } from '@/components/ProductCardArt'
import ProductRow from '@/components/ProductRow'
import Rise from '@/components/Rise'
import RoutineStory, { type StoryStep } from '@/components/RoutineStory'
import SceneVideo from '@/components/SceneVideo'
import ShelfWalk from '@/components/ShelfWalk'
import SiteShell, { JsonLd } from '@/components/SiteShell'
import { getFocusBrands } from '@/lib/brand-focus'
import { BRAND_INFO } from '@/lib/brand-info'
import { getComingCamps } from '@/lib/camp-bookings'
import { campWhen, canBook } from '@/lib/camps'
import { getBrandCollections, getCollections } from '@/lib/collections'
import { getFestival } from '@/lib/festival-store'
import { canOrder, toCard, type Product } from '@/lib/product-types'
import { getProducts } from '@/lib/products'
import { pageMetadata, pharmacySchema, websiteSchema } from '@/lib/seo'
import { getShelfBays } from '@/lib/shelf'
import { buildSearchIndex, searchShop } from '@/lib/shop-search'
import { photoKey } from '@/lib/product-photos'
import { getBrandLogos } from '@/lib/site-content'
import { siteConfig } from '@/lib/site-config'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = {
  ...pageMetadata({
    title: 'MedGlow Pharmacy Bhaktapur | Skin Care and Baby Care in Nepal',
    description: 'Shop sunscreen, face wash, serum, moisturiser and baby care with prices in Nepali rupees. Order online from MedGlow Pharmacy in Dadhikot, Bhaktapur.',
    path: '/',
  }),
  title: { absolute: 'MedGlow Pharmacy Bhaktapur | Skin Care and Baby Care in Nepal' },
}

/** The four things customers do most, right under the header. */
const TASKS = [
  { href: '/shop', label: 'Order now', Icon: ShoppingBag },
  { href: '/how-to-order', label: 'How to order', Icon: Package },
  { href: '/routine', label: 'Find my routine', Icon: Sparkles },
  { href: '/camps', label: 'Health camps', Icon: CalendarHeart },
]

// The photo in the circle: this product when it is in stock, otherwise any product that matches "find". Without "find": a photo from the page it leads to, or a drawn pack.
const NEEDS = [
  { href: '/shop/sunscreen', label: 'Sunscreen', slug: 'dot-and-key-vitamin-c-sunscreen', find: /sunscreen|sun ?block|spf/i },
  { href: '/shop/face-wash-cleanser', label: 'Face wash', slug: 'cerave-foaming-cleanser-473ml', find: /cleanser|face wash/i },
  { href: '/shop/moisturizer-cream', label: 'Moisturiser', slug: 'cetaphil-moisturizer-lotion-236ml', find: /moistur/i },
  { href: '/shop/toner-face-mist', label: 'Toner', slug: '', find: /toner|mist/i },
  { href: '/shop/serum', label: 'Serum', slug: 'cosrx-6-peptide-skin-booster', find: /serum/i },
  { href: '/shop?q=acne', label: 'Acne and pimples', slug: 'acnes-pimple-patch', find: /acne|salicylic|foaming/i },
  { href: '/shop/skin-lightening-de-pigmentation', label: 'Dark spots', slug: 'anua-azelaic-acid-serum', find: /azelaic|vitamin c|glow/i },
  { href: '/shop/lip-care', label: 'Lip care', slug: '', find: /\blip\b/i },
  { href: '/shop/hair-care', label: 'Hair care', slug: '', find: null },
  { href: '/shop/baby-care', label: 'Baby care', slug: 'baby-shampoo-200-ml-johnsons', find: /baby/i },
]

/** The product lines on the home page, by collection address. */
const ROWS = [
  { path: '/shop/sunscreen', title: 'Sunscreen for every day' },
  { path: '/shop/face-wash-cleanser', title: 'Face wash and cleansers' },
  { path: '/shop/moisturizer-cream', title: 'Moisturisers' },
  { path: '/shop/toner-face-mist', title: 'Toners and face mists' },
  { path: '/shop/serum', title: 'Face serums' },
  { path: '/shop/lip-care', title: 'Lip care' },
  { path: '/shop/hair-care', title: 'Hair care' },
  { path: '/shop/baby-care', title: 'For your baby' },
]

/** Every part of the site has its own page. These links lead to the ones that are not in the header. */
const MORE = [
  { href: '/career', title: 'Career', text: 'Work with us at the pharmacy in Dadhikot' },
  { href: '/blog', title: 'Blog', text: 'Skin care guides, myths and news' },
  { href: '/videos', title: 'Videos', text: 'Our most watched skin care videos on TikTok' },
  { href: '/services', title: 'Services', text: 'Skin care guidance, blood samples and baby care' },
  { href: '/contact', title: 'Visit us', text: 'Directions, opening hours and messages' },
]

/** The scrolling story. Each step shows the first of its products that is in stock. */
const STORY: (Omit<StoryStep, 'pack'> & { slugs: string[] })[] = [
  { name: 'Start', title: 'Good skin is', gold: 'a daily habit', text: 'Four small steps, a few minutes each morning. Scroll to see them.', href: '/routine', link: 'Find my routine', slugs: [] },
  { name: 'Clean', title: 'Start with', gold: 'a gentle wash', text: 'Face wash lifts oil, sweat and dust. Massage it in softly, then rinse with cool water.', href: '/shop/face-wash-cleanser', link: 'See face wash', slugs: ['cerave-foaming-cleanser-473ml', 'cerave-hydrating-cleanser-473ml', 'cetaphil-gentle-cleanser-118ml', 'simple-refreshing-facial-wash'] },
  { name: 'Treat', title: 'Then a few', gold: 'drops of serum', text: 'Choose one serum for one concern, such as dark spots. If it is new to you, start with every second day.', href: '/shop/serum', link: 'See serums', slugs: ['anua-azelaic-acid-serum', 'cosrx-6-peptide-skin-booster'] },
  { name: 'Moisturise', title: 'Keep the', gold: 'water in', text: 'A light layer of moisturiser keeps skin soft all day. Oily skin needs it too.', href: '/shop/moisturizer-cream', link: 'See moisturisers', slugs: ['cetaphil-moisturizer-lotion-236ml', 'cetaphil-moisturizer-lotion-118ml', 'simple-light-moisturizer', 'cerave-moisturizer-cream-56ml'] },
  { name: 'Protect', title: 'Last, every day,', gold: 'sunscreen', text: 'Put it on before you go out, also on cloudy days. Add more every two hours in the sun.', href: '/shop/sunscreen', link: 'See sunscreens', slugs: [] },
]

/** Name, what people use it for, what to search. Only words about cosmetic use, never a cure. */
const INGREDIENTS = [
  ['Niacinamide', 'Oily skin and dark marks', 'niacinamide'], ['Vitamin C', 'Dull, tired skin', 'vitamin c'], ['Salicylic acid', 'Oily skin and blackheads', 'salicylic'],
  ['Hyaluronic acid', 'Dry, tight skin', 'hyaluronic'], ['Centella', 'Sensitive skin', 'centella'], ['Ceramides', 'Very dry skin', 'ceramide'],
  ['Rice water', 'Soft, smooth skin', 'rice'], ['Glycolic acid', 'Rough, uneven skin', 'glycolic'], ['Aloe vera', 'Light, cooling care', 'aloe'],
  ['Kojic acid', 'Dark spots', 'kojic'], ['Retinol', 'Fine lines', 'retinol'], ['Rosemary', 'Hair and scalp', 'rosemary'],
  ['Snail mucin', 'Dry skin', 'snail'], ['Tea tree', 'Oily skin', 'tea tree'],
] as const

/** The baby care stickers. Four of these that are in stock are shown. */
const BABY = ['baby-shampoo-200-ml-johnsons', 'kodomo-baby-powder-50-gm', 'johnsons-baby-oil-100-ml', 'johnsons-baby-powder-100-g', 'kodomo-baby-bath-200ml', 'atogla-lotion-200ml']

/** Products marked "Show on home page" come first, then products that have a photo. No product twice in another size, and one brand or type does not fill the row. */
function pickFor(products: Product[], count: number) {
  const ranked = [...products].sort((a, b) => Number(b.featured || false) - Number(a.featured || false) || Number(Boolean(b.image)) - Number(Boolean(a.image)))
  const seen = new Map<string, number>()
  const take = (key: string, limit: number) => {
    const used = seen.get(key) || 0
    seen.set(key, used + 1)
    return used < limit
  }
  const different = ranked.filter((product) => {
    const name = product.name.toLowerCase().replace(/\(?\b\d+(\.\d+)?\s*-?\s*(ml|g|gm|gms|pcs|s)\b\)?|\bacid\b/g, '').replace(/[^a-z]+/g, '')
    return take(`name ${name}`, 1) && (!product.image || take(`photo ${product.image}`, 1))
  })
  const manyTypes = new Set(products.map((product) => product.category)).size > 2
  const first = different.filter((product) => product.featured || (take(`brand ${product.brand}`, 2) && (!manyTypes || take(`type ${product.category}`, 2))))
  return [...new Set([...first, ...different])].slice(0, count)
}

export default async function HomePage() {
  const [products, logos, camps, festival, focus] = await Promise.all([getProducts(), getBrandLogos(), getComingCamps(), getFestival(), getFocusBrands()])
  const inStock = products.filter(canOrder)
  const collections = new Map(getCollections(products).map((collection) => [collection.path, collection.products.filter(canOrder)]))
  const rows = ROWS.map(({ path, title }) => {
    const list = collections.get(path) || []
    return { id: `row-${path.split('/').pop()}`, title, href: path, total: list.length, products: pickFor(list, 12).map(toCard) }
  })
  const searchIndex = buildSearchIndex(products.map(toCard))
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
  const bays = getShelfBays(products)
  const packs = new Map(bays.flatMap((bay) => bay.rows.flat()).map((pack) => [pack.product.slug, pack]))
  // Every ingredient shows a product that has it in its name, if possible a cut-out picture from the shelf. No product twice.
  const shown = new Set<string>()
  const ingredients = INGREDIENTS.map(([name, use, query]) => {
    const found = searchShop(searchIndex, query).found.map(({ product }) => product)
    const named = found.filter((product) => product.name.toLowerCase().includes(query) && !shown.has(product.slug))
    const pack = named.find((product) => packs.has(product.slug)) || found.find((product) => packs.has(product.slug) && !shown.has(product.slug))
    const pick = pack || named.find((product) => product.image)
    if (pick) shown.add(pick.slug)
    return { name, use, query, count: found.length, photo: pack ? packs.get(pack.slug)!.photo : pick?.image || '', cut: Boolean(pack), drawing: pick ? undefined : named[0] || found[0] }
  }).filter((item) => item.count >= 3).slice(0, 12)
  const focusBrands = focus.flatMap((slug) => {
    const brand = brands.find((item) => item.slug === slug), info = BRAND_INFO[slug]
    if (!brand) return []
    const keys = [photoKey(brand.name), photoKey(info?.name || brand.name)], logo = logos.find((item) => keys.includes(photoKey(item.search || item.name)) || keys.includes(photoKey(item.name)))
    // Cut-out pictures from the shelf first, and products that can be ordered now.
    const photos = pickFor(brand.products.filter((product) => product.image || packs.has(product.slug)), 30).sort((a, b) => Number(canOrder(b)) - Number(canOrder(a)) || Number(packs.has(b.slug)) - Number(packs.has(a.slug)))
      .slice(0, 3).map((product) => ({ src: packs.get(product.slug)?.photo || product.image, cut: packs.has(product.slug) }))
    return [{ name: info?.name || brand.name, path: brand.path, logo: logo?.logo_url || '', text: info?.knownFor || '', count: brand.products.length, photos }]
  })
  const babyPacks = BABY.flatMap((slug) => packs.get(slug) || [])
  const story = STORY.map(({ slugs, ...step }) => ({ ...step, pack: slugs.flatMap((slug) => packs.get(slug) || [])[0] || null }))
  // Cut-out pictures from the shelf come first, then ordinary photos. No picture is used twice.
  const used = new Set<string>()
  const needs = NEEDS.map(({ find, slug, ...need }) => {
    if (!find) {
      const own = collections.get(need.href) || []
      const photo = own.find((product) => product.image)?.image || ''
      return { ...need, image: photo, cut: false, drawing: photo ? undefined : own[0] }
    }
    const chosen = inStock.find((product) => product.slug === slug && product.image)
    const pack = packs.get(slug) || (chosen ? undefined : [...packs.values()].find((item) => find.test(item.product.name) && !used.has(item.photo)))
    const image = pack?.photo || chosen?.image || products.find((product) => product.image && find.test(product.name) && !used.has(product.image))?.image || ''
    used.add(image)
    return { ...need, image, cut: Boolean(pack), drawing: undefined }
  })

  return (
    <SiteShell>
      <JsonLd data={pharmacySchema} />
      <JsonLd data={websiteSchema} />
      {festival && <FestivalFall theme={festival.theme} />}

      <nav className="bg-primary py-3" aria-label="Quick links">
        <ul className="wrap grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
          {TASKS.map(({ href, label, Icon }) => <li key={href}><a href={href} {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-white px-2 py-2 text-center text-sm font-semibold leading-tight text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"><Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />{label}</a></li>)}
        </ul>
      </nav>

      <section className="overflow-clip bg-night pt-10 text-white sm:pt-14">
        <div className="wrap flex flex-col gap-7 pb-10 sm:pb-12 lg:flex-row lg:items-end lg:justify-between">
          <h1 className="display max-w-2xl"><Rise text="Skin care and baby care you can trust, in Bhaktapur" /></h1>
          <div className="max-w-sm lg:pb-1">
            <p className="leading-relaxed text-white/85">{products.length} products, honest advice, and home delivery all over Nepal.</p>
            <Link href="/shop" className="btn btn-glow mt-5 px-7">Shop products<ArrowRight className="size-4" aria-hidden="true" /></Link>
          </div>
        </div>
        <ShelfWalk bays={bays} />
      </section>
      <WaveEdge />

      <section className="wrap py-12 sm:py-16" aria-labelledby="needs-title">
        <h2 id="needs-title" className="heading"><Rise scroll text="What are you looking for?" /></h2>
        <ul className="mt-7 grid grid-cols-4 gap-x-3 gap-y-6 sm:grid-cols-5 sm:gap-x-6 lg:grid-cols-10 lg:gap-x-5">
          {needs.map(({ href, label, image, cut, drawing }) => (
            <li key={href}>
              <Link href={href} className="group block text-center text-sm font-medium leading-tight hover:text-primary sm:text-base">
                <span className="mx-auto mb-3 flex aspect-square w-full max-w-32 items-center justify-center overflow-hidden rounded-full bg-secondary transition-colors group-hover:bg-accent">{drawing && <PackDrawing product={drawing} className="size-[92%] transition-transform duration-500 ease-out group-hover:scale-110" />}{image && <img src={image} alt="" width={160} height={160} loading="lazy" className={`transition-transform duration-500 ease-out group-hover:scale-110 ${cut ? 'size-[74%] object-contain drop-shadow-md' : 'size-full object-cover'}`} />}</span>
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <BrandFocus brands={focusBrands} />

      <IngredientShelf items={ingredients} />

      <div className="overflow-clip bg-muted py-12 sm:py-16">
        <div className="wrap grid gap-8 [&>*]:min-w-0 sm:gap-10">{rows.map((row) => <ProductRow key={row.id} {...row} />)}</div>
      </div>

      <OurPromise />

      <RoutineStory steps={story} />

      <BabyPlay packs={babyPacks} />

      <section className="bg-night py-14 text-white sm:py-20" aria-labelledby="camps-title">
        <div className="wrap grid gap-8 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <div>
            <h2 id="camps-title" className="heading"><Rise scroll text="Health camps in Dadhikot" /></h2>
            <p className="mt-3 max-w-sm leading-relaxed text-white/85">{camps.length ? 'Book your place online. Our team confirms it on WhatsApp.' : 'No camp is planned right now. The next one will be announced here.'}</p>
          </div>
          <ul className="border-white/25 [&:not(:empty)]:border-t">
            {camps.map((camp) => (
              <li key={camp.id} className="border-b border-white/25">
                <Link href={`/camps?camp=${camp.id}`} className="group flex items-center gap-5 py-5 transition-colors hover:text-accent">
                  <span className="min-w-0 flex-1"><span className="block font-display text-xl font-semibold tracking-[-0.01em] sm:text-2xl">{camp.title}</span><span className="mt-1 block text-white/85">{campWhen(camp)}</span></span>
                  <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-accent">{canBook(camp) ? 'Book' : 'See'}<ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden="true" /></span>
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
          <SceneVideo name="shop" width={720} height={720} label="3D animation of MedGlow Pharmacy in Harsha Chowk, moving from the street through the door, past the counter and along the shelves" className="mx-auto aspect-square w-full max-w-md rounded-3xl lg:max-w-none" />
        </div>
      </section>

      <nav className="border-t border-border bg-muted py-10 sm:py-14" aria-label="More from MedGlow">
        <ul className="wrap grid gap-x-10 gap-y-2 sm:grid-cols-2 lg:grid-cols-5">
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
