import { canOrder, toCard, type CardProduct, type Product } from '@/lib/product-types'

export type Pack = { photo: string; width: number; height: number; size: number; facings: number; product: CardProduct; about: string; howToUse: string }
export type ShelfBay = { title: string; href: string; rows: Pack[][] }

/** Product photos without their white background: /public/shelf/<name>.webp, with width and height. */
const PHOTOS = {
  'cerave-foaming-cleanser-473ml': [234, 560],
  'cetaphil-gentle-cleanser-118ml': [319, 560],
  'simple-refreshing-face-wash': [268, 560],
  'cerave-hydrating-cleanser-473ml': [230, 560],
  'cetaphil-oily-skin-cleanser-250ml': [304, 560],
  'simple-micellar-gel-face-wash-150ml': [295, 560],
  'cetaphil-moisturizer-lotion-236ml': [348, 560],
  'cerave-moisturizer-cream-56ml': [250, 560],
  'simple-light-moisturizer': [187, 560],
  'anua-azelaic-acid-serum': [243, 559],
  'cosrx-6-peptide-skin-booster': [146, 560],
  'vaseline-petrolium-jelly-120ml': [496, 513],
  'johnsons-baby-shampoo-200-ml': [281, 560],
  'johnsons-baby-powder-100-g': [228, 560],
  'johnsons-baby-oil-100-ml': [249, 560],
  'kodomo-baby-powder-50-gm': [239, 560],
  'dove-nourishing-body-wash': [213, 560],
  'vaseline-cocoa-body-oil-200ml': [231, 560],
  'simple-green-micellar-water-400ml': [208, 560],
  'nivea-lip-care': [357, 560],
} as const

/**
 * What stands on the shelf: product slug, height on the shelf, how many stand side by side,
 * and the photo name when another size of the same product uses the same photo.
 */
type Place = [slug: string, size: number, facings: number, photo?: keyof typeof PHOTOS]
const PLAN: { title: string; href: string; rows: Place[][] }[] = [
  {
    title: 'Face wash',
    href: '/shop/face-wash-cleanser',
    rows: [
      [['cerave-foaming-cleanser-473ml', 0.58, 3], ['cerave-foaming-cleanser-87ml', 0.36, 3, 'cerave-foaming-cleanser-473ml'], ['cetaphil-gentle-cleanser-118ml', 0.42, 3], ['simple-refreshing-face-wash', 0.46, 3]],
      [['cerave-hydrating-cleanser-473ml', 0.58, 3], ['cerave-hydrating-cleanser-87ml', 0.36, 3, 'cerave-hydrating-cleanser-473ml'], ['cetaphil-oily-skin-cleanser-250ml', 0.54, 2], ['cetaphil-oily-skin-cleanser-118ml', 0.42, 2, 'cetaphil-oily-skin-cleanser-250ml'], ['simple-micellar-gel-face-wash-150ml', 0.46, 2]],
    ],
  },
  {
    title: 'Moisturizer and serum',
    href: '/shop/moisturizer-cream',
    rows: [
      [['cetaphil-moisturizer-lotion-236ml', 0.52, 2], ['cetaphil-moisturizer-lotion-118ml', 0.4, 3, 'cetaphil-moisturizer-lotion-236ml'], ['cerave-moisturizer-cream-56ml', 0.36, 4], ['simple-light-moisturizer', 0.46, 4]],
      [['anua-azelaic-acid-serum', 0.34, 4], ['cosrx-6-peptide-skin-booster', 0.4, 4], ['vaseline-petrolium-jelly-120ml', 0.27, 3], ['nivea-lip-care', 0.36, 3]],
    ],
  },
  {
    title: 'Baby care',
    href: '/shop/baby-care',
    rows: [
      [['johnsons-baby-shampoo-200-ml', 0.5, 4], ['johnsons-baby-shampoo-100-ml', 0.38, 4, 'johnsons-baby-shampoo-200-ml'], ['johnsons-baby-powder-100-g', 0.44, 4]],
      [['johnsons-baby-oil-100-ml', 0.46, 4], ['johnsons-baby-oil-50-ml', 0.36, 5, 'johnsons-baby-oil-100-ml'], ['kodomo-baby-powder-50-gm', 0.38, 5]],
    ],
  },
  {
    title: 'Body care',
    href: '/shop/skin-care',
    rows: [
      [['dove-nourishing-body-wash', 0.54, 5], ['vaseline-cocoa-body-oil-200ml', 0.46, 6]],
      [['simple-green-micellar-water-400ml', 0.52, 5], ['simple-micellar-water-200ml', 0.42, 6, 'simple-green-micellar-water-400ml']],
    ],
  },
]

/** Only products people can order now, with the live price. */
export function getShelfBays(products: Product[]): ShelfBay[] {
  const bySlug = new Map(products.filter(canOrder).map((product) => [product.slug, product]))
  const bays = PLAN.map((bay) => ({
    ...bay,
    rows: bay.rows.map((row) => row.flatMap(([slug, size, facings, photoName]): Pack[] => {
      const product = bySlug.get(slug)
      const photo = photoName || slug
      const [width, height] = PHOTOS[photo as keyof typeof PHOTOS]
      return product ? [{ photo: `/shelf/${photo}.webp`, width, height, size, facings, product: toCard(product), about: product.description.slice(0, 260), howToUse: product.howToUse.slice(0, 260) }] : []
    })),
  })).filter((bay) => bay.rows.some((row) => row.length))
  // Wide screens need at least three sections, or the moving shelf would show a gap.
  return bays.length && bays.length < 3 ? [...bays, ...bays, ...bays] : bays
}
