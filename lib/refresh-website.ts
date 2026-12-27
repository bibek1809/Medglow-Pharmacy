import { revalidatePath, revalidateTag } from 'next/cache'
import { slugify } from '@/lib/collections'
import { FESTIVALS_TAG } from '@/lib/festival-store'
import { STORED_PHOTOS_TAG } from '@/lib/stored-photos'

/** Public pages are kept for up to a week. Call this after an admin change so visitors see it at once. */
export function refreshWebsite() {
  revalidateTag(STORED_PHOTOS_TAG, { expire: 0 })
  revalidateTag(FESTIVALS_TAG, { expire: 0 })
  revalidatePath('/', 'layout')
}

/** Product pages show other products of the same type and brand, so they carry both names. */
export const typeName = (type: unknown) => `type-${slugify(String(type || 'none'))}`
export const brandName = (brand: unknown) => `brand-${slugify(String(brand || 'none'))}`

/** After a change to one product: the pages that list it, its own page, and the pages of similar products. The other hundreds of pages stay. */
export function refreshProducts(rows: { slug?: unknown; subcategory?: unknown; brand?: unknown }[]) {
  for (const path of ['/', '/shop', '/brands', '/videos', '/sitemap.xml']) revalidatePath(path)
  revalidatePath('/shop/[collection]', 'page')
  revalidatePath('/brands/[brand]', 'page')
  for (const row of rows) if (row.slug) revalidatePath(`/products/${String(row.slug)}`)
  for (const name of new Set(rows.flatMap((row) => [typeName(row.subcategory), ...(row.brand ? [brandName(row.brand)] : [])]))) revalidateTag(name, { expire: 0 })
}
