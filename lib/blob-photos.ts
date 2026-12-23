import { list } from '@vercel/blob'
import { unstable_cache } from 'next/cache'
import retired from '@/data/retired-photos.json'
import { isBlobConfigured, isPhotoPath, parsePhotoName, photoKey, photoUrl } from '@/lib/product-photos'

// Finds the photos that were uploaded to the private Blob store, by file name:
//   products/<product name>.jpg   product photos
//   logos/<brand name>.png        brand logos
// Nothing has to be linked by hand. New files appear within 3 hours, or at once after
// Admin -> Products -> "Find photos in storage". Each look at the store counts towards the
// monthly Blob limit, so the list is kept for 3 hours.

export const BLOB_PHOTOS_TAG = 'blob-photos'
export type BlobPhoto = { url: string; open: boolean; file: string }
type BlobPhotos = { products: Record<string, BlobPhoto>; logos: Record<string, BlobPhoto> }

/** The first set of photos showed hands and shop shelves. They are skipped, also when they are still in the store. */
export function isRetiredPhoto(pathname: string, size: number) {
  const sizes: Record<string, number> = retired
  return sizes[pathname.split('/').pop() || ''] === size
}

async function readFolder(folder: 'products/' | 'logos/') {
  const found: Record<string, BlobPhoto> = {}
  let cursor: string | undefined
  do {
    const page = await list({ prefix: folder, cursor, limit: 1000 })
    for (const blob of page.blobs) {
      if (!isPhotoPath(blob.pathname) || isRetiredPhoto(blob.pathname, blob.size)) continue
      const { slug, open } = parsePhotoName(blob.pathname)
      const key = photoKey(slug)
      // The shop's own photo always beats an Open Beauty Facts photo.
      if (key && (!found[key] || (found[key].open && !open))) found[key] = { url: photoUrl(blob.pathname, blob.etag), open, file: slug }
    }
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
  return found
}

const readStore = unstable_cache(
  async (): Promise<BlobPhotos> => ({ products: await readFolder('products/'), logos: await readFolder('logos/') }),
  // Every new version of the website looks at the store again.
  ['blob-photos-v3', process.env.VERCEL_DEPLOYMENT_ID || ''],
  { revalidate: 3 * 60 * 60, tags: [BLOB_PHOTOS_TAG] },
)

let addresses: { at: number; byPath: Map<string, string> } | null = null

/** File name -> the one address that the website uses for it. null when the list is not available. */
export async function getPhotoAddresses() {
  if (addresses && Date.now() - addresses.at < 60_000) return addresses.byPath
  const photos = await getBlobPhotos()
  if (!photos) return null
  const byPath = new Map([...Object.values(photos.products), ...Object.values(photos.logos)].map(({ url }) => [decodeURIComponent(url.replace(/^\/product-photo\//, '').replace(/\?.*$/, '')), url]))
  addresses = { at: Date.now(), byPath }
  return byPath
}

/** null when the store is not connected or does not answer. The website then uses its own photos. */
export async function getBlobPhotos(): Promise<BlobPhotos | null> {
  if (!isBlobConfigured()) return null
  try {
    return await readStore()
  } catch (error) {
    console.error('Blob photos could not be listed', error instanceof Error ? error.message : 'unknown error')
    return null
  }
}
