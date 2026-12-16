import { canOrder, toCard, type CardProduct, type Product } from '@/lib/product-types'

/** The body of a product: how deep it is compared with its width. Two bodies stand side by side when the photo shows the box and what is in it; `split` is the line between them, from top to bottom. */
export type Body = { kind: 'bottle' | 'tube' | 'box' | 'pack'; depth: number }
export type Shape = { bodies: Body[]; split?: readonly number[] }
export type Pack = { photo: string; width: number; height: number; size: number; shape: Shape; product: CardProduct; about: string; howToUse: string }
export type ShelfBay = { title: string; href: string; rows: Pack[][] }

/** Product photos without their white background: /public/shelf/<name>.webp, with width and height. */
const PHOTOS = {
  'cerave-foaming-cleanser-473ml': [234, 560],
  'cetaphil-gentle-cleanser-118ml': [319, 560],
  'simple-refreshing-facial-wash': [268, 560],
  'cerave-hydrating-cleanser-473ml': [230, 560],
  'cetaphil-oily-skin-cleanser-250ml': [304, 560],
  'simple-micellar-gel-face-wash-150ml': [295, 560],
  'cetaphil-moisturizer-lotion-236ml': [348, 560],
  'cerave-moisturizer-cream-56ml': [250, 560],
  'simple-light-moisturizer': [187, 560],
  'anua-azelaic-acid-serum': [243, 559],
  'cosrx-6-peptide-skin-booster': [146, 560],
  'vaseline-petrolium-jelly-120ml': [496, 513],
  'baby-shampoo-200-ml-johnsons': [281, 560],
  'johnsons-baby-powder-100-g': [228, 560],
  'johnsons-baby-oil-100-ml': [249, 560],
  'kodomo-baby-powder-50-gm': [239, 560],
  'dove-nourishing-body-wash': [213, 560],
  'vaseline-cocoa-body-oil-200ml': [231, 560],
  'simple-green-micellar-water-400ml': [208, 560],
  'nivea-lip-care': [357, 560],
  '1pct-salicylic-gel-face-wash': [200, 560],
  'dot-and-key-cica-face-wash-100ml': [176, 560],
  'dot-and-key-strawberry-face-wash-100ml': [201, 560],
  'dot-and-key-vitamin-c-face-wash-100ml': [181, 560],
  'hydrating-cleanser-purest-200ml': [208, 560],
  'rice-facewash-100ml': [205, 560],
  'tycore-face-wash-100g': [214, 560],
  'glutacom-face-wash-100ml': [198, 560],
  '1pct-salicylic-acid-moisturizer-50g': [211, 560],
  'acmist-moisturizer-100g': [392, 560],
  'acnemist-anti-acne-moisturizing-gel': [384, 560],
  'dot-and-key-barrier-moisturizer-100g': [357, 560],
  'dot-and-key-cica-moisturizer-60ml': [591, 560],
  'dot-and-key-strawberry-moisturizer-80g': [194, 560],
  'dot-and-key-vitamin-c-moisturizer': [620, 546],
  'kleida-skin-lightening-moisturizer': [189, 560],
  'plum-rice-gel-moisturizer-50g': [604, 560],
  '10pct-niacinamide-serum-10ml': [456, 560],
  '2pct-kojic-acid-serum-30ml': [423, 560],
  'brightening-serum-purest': [362, 560],
  'dot-and-key-barrier-toner-150ml': [399, 560],
  'dot-and-key-cica-toner-150ml': [371, 560],
  '7pct-glycolic-acid-toner-150ml': [313, 560],
  'intensive-hydration-serum': [348, 560],
  'ordinary-glycolic-toner': [217, 560],
  'plum-retinol-serum': [246, 560],
  'pore-minimizing-serum': [439, 560],
  'sali-cinamide-serum': [214, 560],
  'rice-serum-mamaearth': [238, 560],
  '1pct-hyaluronic-sunscreen-aqua-gel-50g': [173, 560],
  'ad-sunnyguard-spf-30-cream': [283, 560],
  'dot-and-key-cica-sunscreen-50g': [480, 560],
  'dot-and-key-vitamin-c-sunscreen': [533, 560],
  'dot-and-key-warm-ivory-tinted': [525, 560],
  'kleida-sunsafe-50g': [169, 560],
  'rice-sunscreen-mamaearth-50g': [308, 560],
  'shadow-kids-spf-30-lotion': [375, 560],
  'shadow-spf-50-fixderma': [354, 560],
  'uv-doux-mineral-50g': [237, 560],
  'spf-50-dry-touch-sunscreen-purest': [415, 560],
  'aiwibi-nb22-pcs': [516, 560],
  'aiwibi-pacifier': [231, 560],
  'aiwibi-rash-cream-50-g': [235, 560],
  'atogla-lotion-200ml': [248, 560],
  'diaper-rash-cream-20-g-himalaya': [620, 329],
  'kodomo-baby-bath-200ml': [242, 560],
  'kodomo-bandn-cleanser-750ml': [276, 560],
  'kodomo-laundry-detergent-1000-ml': [248, 560],
  'mumbuds-nb-22-pcs': [447, 560],
  'bare-anatomy-color-protect-shampoo-250ml': [191, 560],
  'bare-anatomy-damage-repair-shampoo': [193, 560],
  'bare-anatomy-rosemary-shampoo-200ml': [160, 560],
  'bare-anatomy-ultra-smoothing-shampoo-250ml': [191, 560],
  'cap-exfoliating-bodywash': [262, 560],
  'cap-hydrating-bodywash': [294, 560],
  'cap-salicylic-bodywash': [264, 560],
  'the-bath-strawberry-shower-gel': [236, 560],
  'dot-and-key-barrier-body-lotion': [258, 560],
  'dot-and-key-vitamin-c-body-lotion': [267, 560],
  'sensibio-h20-250ml': [215, 560],
  'wonder-ceramide-toner-300ml': [158, 560],
} as const

const bottle = (depth: number): Body => ({ kind: 'bottle', depth })
const box = (depth: number): Body => ({ kind: 'box', depth })
const TUBE: Body = { kind: 'tube', depth: 0.9 }
const ROUND = bottle(1)
const FLAT = bottle(0.55) // most shampoo and lotion bottles are wider than deep

/** Everything that is not listed here is a box. */
const SHAPES: Partial<Record<keyof typeof PHOTOS, Shape>> = {
  ...Object.fromEntries(['cerave-foaming-cleanser-473ml', 'cetaphil-gentle-cleanser-118ml', 'cerave-hydrating-cleanser-473ml', 'cetaphil-oily-skin-cleanser-250ml', 'cetaphil-moisturizer-lotion-236ml', 'baby-shampoo-200-ml-johnsons', 'johnsons-baby-powder-100-g', 'johnsons-baby-oil-100-ml', 'kodomo-baby-powder-50-gm', 'dove-nourishing-body-wash', 'vaseline-cocoa-body-oil-200ml', 'simple-green-micellar-water-400ml', 'atogla-lotion-200ml', 'kodomo-baby-bath-200ml', 'kodomo-bandn-cleanser-750ml', 'kodomo-laundry-detergent-1000-ml', 'cap-exfoliating-bodywash', 'cap-hydrating-bodywash', 'cap-salicylic-bodywash', 'dot-and-key-barrier-body-lotion', 'dot-and-key-vitamin-c-body-lotion'].map((slug) => [slug, { bodies: [FLAT] }])),
  ...Object.fromEntries(['simple-light-moisturizer', 'hydrating-cleanser-purest-200ml', 'bare-anatomy-rosemary-shampoo-200ml', 'the-bath-strawberry-shower-gel', 'sensibio-h20-250ml', 'wonder-ceramide-toner-300ml'].map((slug) => [slug, { bodies: [ROUND] }])),
  ...Object.fromEntries(['simple-refreshing-facial-wash', 'simple-micellar-gel-face-wash-150ml', 'cerave-moisturizer-cream-56ml', '1pct-salicylic-gel-face-wash', 'dot-and-key-cica-face-wash-100ml', 'dot-and-key-strawberry-face-wash-100ml', 'dot-and-key-vitamin-c-face-wash-100ml', 'rice-facewash-100ml', '1pct-salicylic-acid-moisturizer-50g'].map((slug) => [slug, { bodies: [TUBE] }])),
  'vaseline-petrolium-jelly-120ml': { bodies: [bottle(0.75)] },
  'nivea-lip-care': { bodies: [box(0.08)] }, // a lip balm on a card
  'aiwibi-nb22-pcs': { bodies: [{ kind: 'pack', depth: 0.5 }] },
  'mumbuds-nb-22-pcs': { bodies: [{ kind: 'pack', depth: 0.5 }] },
  'dot-and-key-cica-moisturizer-60ml': { bodies: [box(0.9)] },
  'dot-and-key-vitamin-c-moisturizer': { bodies: [box(0.9)] },
  'plum-rice-gel-moisturizer-50g': { bodies: [box(0.9)] },
  'diaper-rash-cream-20-g-himalaya': { bodies: [box(0.25)] },
  'anua-azelaic-acid-serum': { bodies: [box(0.9)] },
  'cosrx-6-peptide-skin-booster': { bodies: [box(0.95)] },
  'ordinary-glycolic-toner': { bodies: [box(0.8)] },
  'plum-retinol-serum': { bodies: [box(0.9)] },
  'sali-cinamide-serum': { bodies: [box(0.9)] },
  'rice-serum-mamaearth': { bodies: [box(0.9)] },
  'acmist-moisturizer-100g': { bodies: [box(0.6), TUBE], split: [209, 210, 214, 217, 220, 223, 227, 229, 230] },
  'acnemist-anti-acne-moisturizing-gel': { bodies: [box(0.6), TUBE], split: [205, 206, 210, 214, 218, 223, 227, 228, 229] },
  'dot-and-key-barrier-moisturizer-100g': { bodies: [box(0.6), TUBE], split: [177, 182, 182, 183, 184, 186, 187, 188, 184] },
  '10pct-niacinamide-serum-10ml': { bodies: [box(0.8), ROUND], split: [305, 305, 305, 289, 289, 273, 272, 272, 271] },
  '2pct-kojic-acid-serum-30ml': { bodies: [box(0.8), ROUND], split: [270, 272, 274, 263, 256, 257, 259, 259, 266] },
  'brightening-serum-purest': { bodies: [box(0.9), ROUND], split: [211, 211, 202, 196, 188, 188, 188, 189, 189] },
  'dot-and-key-barrier-toner-150ml': { bodies: [box(0.8), ROUND], split: [238, 237, 227, 223, 217, 212, 207, 206, 216] },
  'dot-and-key-cica-toner-150ml': { bodies: [box(0.8), ROUND], split: [225, 223, 214, 211, 205, 200, 196, 197, 210] },
  '7pct-glycolic-acid-toner-150ml': { bodies: [box(0.8), ROUND], split: [167, 167, 169, 169, 169, 169, 169, 159, 159] },
  'intensive-hydration-serum': { bodies: [box(0.9), ROUND], split: [221, 220, 207, 200, 188, 186, 185, 184, 183] },
  'pore-minimizing-serum': { bodies: [box(0.8), ROUND], split: [299, 298, 295, 280, 276, 264, 262, 262, 266] },
  'dot-and-key-cica-sunscreen-50g': { bodies: [box(0.5), FLAT], split: [310, 313, 290, 284, 278, 275, 272, 270, 287] },
  'dot-and-key-vitamin-c-sunscreen': { bodies: [box(0.5), FLAT], split: [324, 332, 313, 308, 304, 299, 295, 291, 289] },
  'dot-and-key-warm-ivory-tinted': { bodies: [box(0.5), FLAT], split: [300, 300, 300, 297, 298, 300, 303, 308, 318] },
  'rice-sunscreen-mamaearth-50g': { bodies: [box(0.8), ROUND], split: [200, 199, 198, 194, 194, 193, 188, 187, 186] },
  'shadow-kids-spf-30-lotion': { bodies: [box(0.6), TUBE], split: [206, 204, 204, 203, 203, 203, 202, 202, 203] },
  'shadow-spf-50-fixderma': { bodies: [box(0.6), TUBE], split: [170, 171, 175, 179, 182, 186, 190, 194, 197] },
  'spf-50-dry-touch-sunscreen-purest': { bodies: [box(0.6), TUBE], split: [220, 220, 222, 224, 226, 228, 229, 229, 229] },
}
/** What stands on the shelf: every product once, with its height on the shelf. */
type Place = [slug: keyof typeof PHOTOS, size: number]
const PLAN: { title: string; href: string; rows: Place[][] }[] = [
  {
    title: 'Face wash',
    href: '/shop/face-wash-cleanser',
    rows: [
      [['cerave-foaming-cleanser-473ml', 0.6], ['1pct-salicylic-gel-face-wash', 0.51], ['dot-and-key-cica-face-wash-100ml', 0.51], ['cetaphil-gentle-cleanser-118ml', 0.53], ['rice-facewash-100ml', 0.52], ['tycore-face-wash-100g', 0.48], ['simple-refreshing-facial-wash', 0.53], ['dot-and-key-vitamin-c-face-wash-100ml', 0.51], ['hydrating-cleanser-purest-200ml', 0.55]],
      [['cerave-hydrating-cleanser-473ml', 0.6], ['dot-and-key-strawberry-face-wash-100ml', 0.53], ['cetaphil-oily-skin-cleanser-250ml', 0.6], ['glutacom-face-wash-100ml', 0.49], ['simple-micellar-gel-face-wash-150ml', 0.55], ['simple-green-micellar-water-400ml', 0.6]],
    ],
  },
  {
    title: 'Moisturizer',
    href: '/shop/moisturizer-cream',
    rows: [
      [['cetaphil-moisturizer-lotion-236ml', 0.6], ['dot-and-key-strawberry-moisturizer-80g', 0.48], ['acmist-moisturizer-100g', 0.48], ['simple-light-moisturizer', 0.53], ['dot-and-key-barrier-moisturizer-100g', 0.51], ['kleida-skin-lightening-moisturizer', 0.53], ['dot-and-key-cica-moisturizer-60ml', 0.3]],
      [['cerave-moisturizer-cream-56ml', 0.46], ['dot-and-key-vitamin-c-moisturizer', 0.3], ['acnemist-anti-acne-moisturizing-gel', 0.48], ['plum-rice-gel-moisturizer-50g', 0.3], ['1pct-salicylic-acid-moisturizer-50g', 0.46], ['vaseline-petrolium-jelly-120ml', 0.31], ['nivea-lip-care', 0.39]],
    ],
  },
  {
    title: 'Serum and toner',
    href: '/shop/serum',
    rows: [
      [['dot-and-key-barrier-toner-150ml', 0.55], ['10pct-niacinamide-serum-10ml', 0.44], ['ordinary-glycolic-toner', 0.53], ['anua-azelaic-acid-serum', 0.41], ['brightening-serum-purest', 0.48], ['plum-retinol-serum', 0.44], ['rice-serum-mamaearth', 0.46]],
      [['cosrx-6-peptide-skin-booster', 0.51], ['2pct-kojic-acid-serum-30ml', 0.44], ['dot-and-key-cica-toner-150ml', 0.55], ['sali-cinamide-serum', 0.44], ['intensive-hydration-serum', 0.48], ['7pct-glycolic-acid-toner-150ml', 0.48], ['pore-minimizing-serum', 0.44], ['wonder-ceramide-toner-300ml', 0.6]],
    ],
  },
  {
    title: 'Sunscreen',
    href: '/shop/sunscreen',
    rows: [
      [['dot-and-key-vitamin-c-sunscreen', 0.48], ['uv-doux-mineral-50g', 0.55], ['shadow-kids-spf-30-lotion', 0.55], ['1pct-hyaluronic-sunscreen-aqua-gel-50g', 0.48], ['dot-and-key-cica-sunscreen-50g', 0.48], ['ad-sunnyguard-spf-30-cream', 0.51]],
      [['spf-50-dry-touch-sunscreen-purest', 0.51], ['dot-and-key-warm-ivory-tinted', 0.48], ['kleida-sunsafe-50g', 0.51], ['shadow-spf-50-fixderma', 0.53], ['rice-sunscreen-mamaearth-50g', 0.51]],
    ],
  },
  {
    title: 'Baby care',
    href: '/shop/baby-care',
    rows: [
      [['baby-shampoo-200-ml-johnsons', 0.57], ['aiwibi-nb22-pcs', 0.57], ['atogla-lotion-200ml', 0.53], ['kodomo-baby-bath-200ml', 0.6], ['aiwibi-pacifier', 0.44], ['johnsons-baby-powder-100-g', 0.51]],
      [['mumbuds-nb-22-pcs', 0.55], ['johnsons-baby-oil-100-ml', 0.53], ['kodomo-bandn-cleanser-750ml', 0.6], ['aiwibi-rash-cream-50-g', 0.44], ['kodomo-laundry-detergent-1000-ml', 0.6], ['kodomo-baby-powder-50-gm', 0.44], ['diaper-rash-cream-20-g-himalaya', 0.21]],
    ],
  },
  {
    title: 'Hair and body',
    href: '/shop/skin-care',
    rows: [
      [['dove-nourishing-body-wash', 0.6], ['bare-anatomy-color-protect-shampoo-250ml', 0.6], ['cap-exfoliating-bodywash', 0.55], ['dot-and-key-barrier-body-lotion', 0.55], ['vaseline-cocoa-body-oil-200ml', 0.55], ['the-bath-strawberry-shower-gel', 0.6]],
      [['bare-anatomy-rosemary-shampoo-200ml', 0.6], ['cap-hydrating-bodywash', 0.55], ['dot-and-key-vitamin-c-body-lotion', 0.53], ['bare-anatomy-damage-repair-shampoo', 0.6], ['cap-salicylic-bodywash', 0.55], ['sensibio-h20-250ml', 0.6], ['bare-anatomy-ultra-smoothing-shampoo-250ml', 0.6]],
    ],
  },
]

/** Only products people can order now, with the live price. */
export function getShelfBays(products: Product[]): ShelfBay[] {
  const bySlug = new Map(products.filter(canOrder).map((product) => [product.slug, product]))
  const bays = PLAN.map((bay) => ({
    ...bay,
    rows: bay.rows.map((row) => row.flatMap(([slug, size]): Pack[] => {
      const product = bySlug.get(slug)
      const [width, height] = PHOTOS[slug]
      return product ? [{ photo: `/shelf/${slug}.webp`, width, height, size, shape: SHAPES[slug] || { bodies: [box(0.6)] }, product: toCard(product), about: product.description.slice(0, 260), howToUse: product.howToUse.slice(0, 260) }] : []
    })),
  })).filter((bay) => bay.rows.some((row) => row.length))
  // Wide screens need at least three sections, or the moving shelf would show a gap.
  return bays.length && bays.length < 3 ? [...bays, ...bays, ...bays] : bays
}
