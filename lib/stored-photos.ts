import { unstable_cache } from 'next/cache'
import bundled from '@/data/bundled-photos.json'
import retired from '@/data/retired-photos.json'
import { renewWithin, RETRY, WEEK } from '@/lib/page-life'
import { isStoreReady, listFiles } from '@/lib/photo-store'
import { isPhotoPath, parsePhotoName, photoKey, photoUrl } from '@/lib/product-photos'

// Finds the photos in the shop's private storage, by file name:
//   products/<product name>.jpg   product photos
//   logos/<brand name>.png        brand logos
// Nothing has to be linked by hand. Photos from Admin or GitHub appear at once.
// After an upload straight into Backblaze: Admin -> Products -> "Find photos in storage".

export const STORED_PHOTOS_TAG = 'stored-photos'
export type StoredPhoto = { url: string; open: boolean; file: string }
type StoredPhotos = { products: Record<string, StoredPhoto>; logos: Record<string, StoredPhoto> }

/** The first set of photos showed hands and shop shelves. They are skipped, also when they are still in the store. */
export function isRetiredPhoto(pathname: string, size: number) {
  const sizes: Record<string, number> = retired
  return sizes[pathname.split('/').pop() || ''] === size
}

async function readFolder(folder: 'products/' | 'logos/') {
  const found: Record<string, StoredPhoto> = {}
  for (const file of await listFiles(folder)) {
    if (!isPhotoPath(file.pathname) || isRetiredPhoto(file.pathname, file.size)) continue
    const { slug, open } = parsePhotoName(file.pathname)
    const key = photoKey(slug)
    // The shop's own photo always beats an Open Beauty Facts photo.
    if (key && (!found[key] || (found[key].open && !open))) found[key] = { url: photoUrl(file.pathname, file.etag), open, file: slug }
  }
  return found
}

const readStore = unstable_cache(
  async (): Promise<StoredPhotos> => ({ products: await readFolder('products/'), logos: await readFolder('logos/') }),
  // Every new version of the website looks at the store again.
  ['stored-photos-v1', process.env.VERCEL_DEPLOYMENT_ID || ''],
  { revalidate: WEEK, tags: [STORED_PHOTOS_TAG] },
)

let addresses: { at: number; byPath: Map<string, string> } | null = null

/** File name -> the one address that the website uses for it. */
export async function getPhotoAddresses() {
  if (addresses && Date.now() - addresses.at < 60_000) return addresses.byPath
  const photos = await getStoredPhotos()
  const byPath = new Map([...Object.values(photos.products), ...Object.values(photos.logos)].map(({ url }) => [decodeURIComponent(url.replace(/^\/product-photo\//, '').replace(/\?.*$/, '')), url]))
  addresses = { at: Date.now(), byPath }
  return byPath
}

/** The photos in public/products, which always work: file name -> version. */
const BUNDLED: Record<string, string> = bundled
const ownPhotos: Record<string, StoredPhoto> = {}
for (const [name, version] of Object.entries(BUNDLED)) {
  const { slug, open } = parsePhotoName(name)
  const key = photoKey(slug)
  if (!ownPhotos[key] || (ownPhotos[key].open && !open)) ownPhotos[key] = { url: photoUrl(`products/${name}`, version), open, file: slug }
}
/** The same photo in the website files, for the moment when no storage answers. */
export function bundledAddress(pathname: string) {
  const name = pathname.replace(/^products\//, '')
  return pathname.startsWith('products/') && BUNDLED[name] ? `/products/${encodeURIComponent(name)}?v=${BUNDLED[name]}` : null
}

/**
 * When the very same photo also comes with the website, its address there: Vercel sends it without starting the server.
 * Another version, or a photo that is only in the storage, keeps its /product-photo/ address.
 */
export function quickAddress(url: string) {
  const [, name, version] = url.match(/^\/product-photo\/products\/([^/?]+)\?v=(\w+)$/) || []
  return name && BUNDLED[decodeURIComponent(name)] === version ? `/products/${name}?v=${version}` : url
}

/** The photos in the storage, together with the ones that come with the website. */
export async function getStoredPhotos(): Promise<StoredPhotos> {
  let saved: StoredPhotos = { products: {}, logos: {} }
  if (isStoreReady()) {
    try { saved = await readStore() } catch (error) {
      console.error('Photos could not be listed', error instanceof Error ? error.message : 'unknown error')
      await renewWithin(RETRY)
    }
  }
  const products = { ...ownPhotos }
  // A photo that was uploaded later beats the one in the website files.
  for (const [key, photo] of Object.entries(saved.products)) if (!products[key] || !photo.open || products[key].open) products[key] = photo
  return { products, logos: saved.logos }
}
