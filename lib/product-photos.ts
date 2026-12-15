// The Vercel Blob store is private, so browsers cannot open blob URLs directly.
// Product photos are served by app/product-photo/[...path]/route.ts instead.

/** Only these folders of the store are ever shown to visitors. */
export const PHOTO_FOLDERS = ['products/', 'catalog/'] as const

const PHOTO_PATH = /^(?:products|catalog)\/(?:[\w-]+\/)*[\w-][\w.-]*\.(?:jpe?g|png|webp)$/i

/** Files named "<slug>--obf.jpg" are Open Beauty Facts photos and need a CC BY-SA credit. */
export const OPEN_PHOTO_SUFFIX = '--obf'

export function isPhotoPath(pathname: string) {
  return PHOTO_PATH.test(pathname) && !pathname.includes('..')
}

export function photoUrl(pathname: string, version?: string) {
  const tag = (version || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12)
  return `/product-photo/${pathname}${tag ? `?v=${tag}` : ''}`
}

/** "products/my-slug--obf.jpg" → { slug: "my-slug", open: true } */
export function parsePhotoName(pathname: string) {
  const name = (pathname.split('/').pop() || '').replace(/\.[^.]+$/, '').toLowerCase()
  const open = name.endsWith(OPEN_PHOTO_SUFFIX)
  return { slug: open ? name.slice(0, -OPEN_PHOTO_SUFFIX.length) : name, open }
}

/** Photos that are part of the website files, not of the Blob store. */
export function isBundledPhoto(image: string) {
  return image.startsWith('/products/') || image.startsWith('/products_uploaded/')
}

export function needsPhotoCredit(image: string) {
  return isBundledPhoto(image) || image.includes(`${OPEN_PHOTO_SUFFIX}.`)
}

export function isBlobConfigured() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)
}
