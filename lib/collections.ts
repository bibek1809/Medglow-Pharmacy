import type { Product } from '@/lib/product-types'

/** A page that lists one kind of product, e.g. /shop/sunscreen or /brands/cerave. */
export type Collection = { slug: string; path: string; name: string; title: string; description: string; intro: string; products: Product[] }

export function slugify(value: string) {
  return value.toLowerCase().replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

// Plain names and helpful introductions, written for customers and search engines.
const COPY: Record<string, { name: string; intro: string }> = {
  'skin-care': { name: 'Skin care', intro: 'Face wash, sunscreen, serum, moisturiser and more for every skin type. Not sure what suits you? Ask GlowMaya in the chat or message our pharmacy team.' },
  'baby-care': { name: 'Baby care', intro: 'Diapers, wipes, bath, oil and oral care for newborns and toddlers, from names that parents in Nepal already know.' },
  sunscreen: { name: 'Sunscreen', intro: 'Sunscreen is the one product every skin type needs each morning. Choose SPF 30 or higher, use two finger lengths for face and neck, and put it on again every two hours outdoors.' },
  'moisturizer-cream': { name: 'Moisturiser and cream', intro: 'A gel or light lotion suits oily skin. A cream with ceramides suits dry or sensitive skin. Use it after washing, while your skin is still a little damp.' },
  'face-wash-cleanser': { name: 'Face wash and cleanser', intro: 'Wash your face twice a day. Pick a foaming or salicylic acid wash for oily, acne-prone skin, and a gentle hydrating cleanser for dry or sensitive skin.' },
  serum: { name: 'Face serum', intro: 'Serums treat one concern at a time: niacinamide for oil and marks, vitamin C for dullness, hyaluronic acid for dryness. Start one new serum at a time and use sunscreen in the day.' },
  'soap-cleansing-bar': { name: 'Soap and cleansing bars', intro: 'Cleansing bars for face and body, from mild daily soaps to medicated bars. Check the pack to see if a bar is made for the face.' },
  'skin-lightening-de-pigmentation': { name: 'Dark spots and pigmentation', intro: 'Products for dark spots, marks and uneven tone. They work slowly, and only with daily sunscreen. Ask our pharmacist before using strong creams, or if you are pregnant or breastfeeding.' },
  'lip-care': { name: 'Lip care', intro: 'Lip balms for dry, chapped lips. In the day, choose one with SPF.' },
  'hair-care': { name: 'Hair care', intro: 'Shampoo, conditioner, oil and serum for everyday hair care. If you lose a lot of hair suddenly, or your scalp is sore, ask our pharmacist before you buy.' },
  'toner-face-mist': { name: 'Toner and face mist', intro: 'Use toner after washing and before serum. Hydrating toners suit dry skin, and exfoliating ones suit oily skin a few nights a week.' },
  'sheet-face-mask': { name: 'Face masks', intro: 'Sheet masks, clay masks and peel-off masks for a quick boost once or twice a week.' },
  'body-wash-shower-gel': { name: 'Body wash and shower gel', intro: 'Body washes that clean without leaving your skin tight, including gentle options for dry skin.' },
  'body-lotion-oil': { name: 'Body lotion and oil', intro: 'Lotions and oils that keep body skin soft. Put them on just after a shower.' },
  'exfoliator-peel': { name: 'Exfoliators and peels', intro: 'Exfoliate one to three nights a week, not every day, and always wear sunscreen the next morning.' },
  'diapers-and-pants': { name: 'Baby diapers and pants', intro: 'Tape diapers for newborns and pull-up pants for active babies. Choose the size by your baby’s weight, shown on each pack.' },
  'baby-bath-and-hair-care': { name: 'Baby bath and shampoo', intro: 'Mild washes and shampoos made for delicate baby skin and eyes.' },
  'baby-oral-care': { name: 'Baby oral care', intro: 'Soft brushes and toothpaste for small teeth. Use a rice-grain amount under three years and a pea-size amount after that.' },
  'diaper-rash-care': { name: 'Diaper rash care', intro: 'Creams that protect skin under the diaper. If a rash lasts more than three days or has blisters, see a doctor.' },
}

function display(name: string) {
  return COPY[slugify(name)]?.name || name
}

function build(slug: string, path: string, rawName: string, products: Product[]): Collection {
  const name = COPY[slug]?.name || rawName
  const brands = topBrands(products).slice(0, 3)
  return {
    slug,
    path,
    name,
    title: `${name} price in Nepal`,
    description: `${products.length} ${name.toLowerCase()} products${brands.length ? ` from ${brands.join(', ')} and more` : ''}, with prices in Nepali rupees. Order on WhatsApp from MedGlow Pharmacy in Dadhikot, Bhaktapur.`,
    intro: COPY[slug]?.intro || `Compare prices and order ${name.toLowerCase()} from MedGlow Pharmacy in Dadhikot, Bhaktapur. Our team confirms stock and delivery on WhatsApp.`,
    products,
  }
}

export function topBrands(products: Product[]) {
  const counts = new Map<string, number>()
  for (const { brand } of products) if (brand) counts.set(brand, (counts.get(brand) || 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([brand]) => brand)
}

/** Both departments first, then every product type from biggest to smallest. */
export function getCollections(products: Product[]): Collection[] {
  const skin = products.filter((product) => product.department === 'skincare')
  const baby = products.filter((product) => product.department === 'baby-care')
  const groups = new Map<string, { name: string; products: Product[] }>()
  for (const product of products) {
    const slug = slugify(product.category)
    if (!slug || slug === 'skin-care' || slug === 'baby-care') continue
    const group = groups.get(slug) || { name: product.category, products: [] }
    group.products.push(product)
    groups.set(slug, group)
  }
  return [
    ...(skin.length ? [build('skin-care', '/shop/skin-care', 'Skin care', skin)] : []),
    ...(baby.length ? [build('baby-care', '/shop/baby-care', 'Baby care', baby)] : []),
    ...[...groups].sort((a, b) => b[1].products.length - a[1].products.length).map(([slug, group]) => build(slug, `/shop/${slug}`, group.name, group.products)),
  ]
}

/** Brands with at least two products get their own page. */
export function getBrandCollections(products: Product[]): Collection[] {
  const groups = new Map<string, { name: string; products: Product[] }>()
  for (const product of products) {
    const slug = slugify(product.brand)
    if (!slug) continue
    const group = groups.get(slug) || { name: product.brand, products: [] }
    group.products.push(product)
    groups.set(slug, group)
  }
  return [...groups].filter(([, group]) => group.products.length > 1).sort((a, b) => b[1].products.length - a[1].products.length || a[1].name.localeCompare(b[1].name)).map(([slug, group]) => {
    const types = [...new Set(group.products.map((product) => product.category).filter(Boolean).map((category) => display(category).toLowerCase()))].slice(0, 3)
    return {
      slug,
      path: `/brands/${slug}`,
      name: group.name,
      title: `${group.name} products price in Nepal`,
      description: `${group.products.length} ${group.name} products${types.length ? `, including ${types.join(', ')}` : ''}, with prices in Nepali rupees. Order on WhatsApp from MedGlow Pharmacy, Dadhikot, Bhaktapur.`,
      intro: `See the ${group.name} range at our Dadhikot store${types.length ? `: ${types.join(', ')}` : ''}. Our team confirms stock and delivery on WhatsApp.`,
      products: group.products,
    }
  })
}

/** Where a product sits in the shop, used for breadcrumbs. */
export function collectionPathFor(product: Pick<Product, 'category' | 'department'>) {
  const slug = slugify(product.category)
  const department = product.department === 'baby-care' ? 'baby-care' : 'skin-care'
  return !slug || slug === 'skin-care' || slug === 'baby-care' ? { name: display(department), path: `/shop/${department}` } : { name: display(product.category), path: `/shop/${slug}` }
}
