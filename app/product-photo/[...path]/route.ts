import { get } from '@vercel/blob'
import { getPhotoAddresses } from '@/lib/blob-photos'
import { isPhotoPath } from '@/lib/product-photos'
import { countLimits, countRequest, visitorKey } from '@/lib/rate-limit'

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const pleaseWait = (seconds: number) => new Response('Please wait a moment', { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(seconds) } })

// Shows product photos from the private Blob store. Only image files in the product folders are served.
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  // Vercel keeps copies of the photos, so only new ones come this far. Nobody needs more than this in a minute.
  const visitor = visitorKey(request.headers)
  const wait = countRequest(`photos:${visitor}`, 1200, 60_000)
  if (wait) return pleaseWait(wait)
  let pathname = (await params).path.join('/')
  try { pathname = decodeURIComponent(pathname) } catch { return new Response('Not found', { status: 404 }) }
  if (!isPhotoPath(pathname)) return new Response('Not found', { status: 404 })
  // Each look at the store counts towards its monthly limit. Vercel keeps a copy for every address, so the address that the
  // website uses costs almost nothing. Invented names and endings (?v=123) always reach the store: only a few are allowed.
  const addresses = await getPhotoAddresses()
  const known = addresses?.get(pathname)
  if (addresses && (!known || new URL(request.url).search !== (known.match(/\?.*$/)?.[0] || ''))) {
    const seconds = countLimits(`other-photos:${visitor}`, [[60, 60_000], [200, 60 * 60_000]]) || countLimits('other-photos', [[600, 60 * 60_000]])
    if (seconds) return pleaseWait(seconds)
  }
  try {
    const result = await get(pathname, { access: 'private' })
    if (!result || result.statusCode !== 200 || !IMAGE_TYPES.has(result.blob.contentType)) return new Response('Not found', { status: 404 })
    return new Response(result.stream, {
      headers: {
        'Content-Type': result.blob.contentType,
        // Links carry ?v=<version>, so a replaced photo gets a new address.
        'Cache-Control': 'public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400',
      },
    })
  } catch (error) {
    console.error('Product photo failed', pathname, error)
    return new Response('Photo unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
