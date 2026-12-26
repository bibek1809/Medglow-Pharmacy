import { get } from '@vercel/blob'
import { readFile } from '@/lib/photo-store'
import { bundledAddress, getPhotoAddresses } from '@/lib/stored-photos'
import { isPhotoPath } from '@/lib/product-photos'
import { countLimits, countRequest, visitorKey } from '@/lib/rate-limit'

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const pleaseWait = (seconds: number) => new Response('Please wait a moment', { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(seconds) } })

// Shows product photos: from Vercel Blob while it works, then from Supabase, then from the website's own files. Only image files in the product folders are served.
let blobRestsUntil = 0
/** The photo from Vercel Blob, when it has exactly this version. An older copy there must not hide a new photo. */
async function fromBlob(pathname: string, version: string) {
  if (!version || Date.now() < blobRestsUntil || !(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID)) return null
  try {
    const result = await get(pathname, { access: 'private', abortSignal: AbortSignal.timeout(4000) })
    if (!result || result.statusCode !== 200) return null
    if (result.blob.etag.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) !== version || !IMAGE_TYPES.has(result.blob.contentType)) { await result.stream.cancel(); return null }
    return { body: result.stream, type: result.blob.contentType }
  } catch (error) {
    // The store is full for this month, or does not answer: leave it alone for ten minutes.
    blobRestsUntil = Date.now() + 10 * 60_000
    console.error('Vercel Blob does not answer, using the other copies', error instanceof Error ? error.message : 'unknown error')
    return null
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  // Vercel keeps copies of the photos, so only new ones come this far. Nobody needs more than this in a minute.
  const visitor = visitorKey(request.headers)
  const wait = countRequest(`photos:${visitor}`, 1200, 60_000)
  if (wait) return pleaseWait(wait)
  let pathname = (await params).path.join('/')
  try { pathname = decodeURIComponent(pathname) } catch { return new Response('Not found', { status: 404 }) }
  if (!isPhotoPath(pathname)) return new Response('Not found', { status: 404 })
  // The storage can only send a limited amount each month. Vercel keeps a copy for every address, so the address that the
  // website uses costs almost nothing. Invented names and endings (?v=123) always reach the store: only a few are allowed.
  const addresses = await getPhotoAddresses()
  const known = addresses.get(pathname)
  const url = new URL(request.url)
  if (!known || url.search !== (known.match(/\?.*$/)?.[0] || '')) {
    const seconds = countLimits(`other-photos:${visitor}`, [[60, 60_000], [200, 60 * 60_000]]) || countLimits('other-photos', [[600, 60 * 60_000]])
    if (seconds) return pleaseWait(seconds)
  }
  const own = bundledAddress(pathname)
  const useOwn = () => new Response(null, { status: 307, headers: { Location: own || '/', 'Cache-Control': 'public, max-age=300, s-maxage=3600' } })
  try {
    let photo = await fromBlob(pathname, url.searchParams.get('v') || '')
    if (!photo) {
      const saved = await readFile(pathname)
      if (saved && IMAGE_TYPES.has(saved.type)) photo = { body: saved.stream(), type: saved.type }
    }
    if (!photo) return own ? useOwn() : new Response('Not found', { status: 404 })
    return new Response(photo.body, {
      headers: {
        'Content-Type': photo.type,
        // Links carry ?v=<version>, so a replaced photo gets a new address.
        'Cache-Control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400',
      },
    })
  } catch (error) {
    console.error('Product photo failed', pathname, error instanceof Error ? error.message : 'unknown error')
    if (own) return useOwn()
    return new Response('Photo unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
