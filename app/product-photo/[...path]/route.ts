import { get } from '@vercel/blob'
import { isPhotoPath } from '@/lib/product-photos'
import { countRequest, visitorKey } from '@/lib/rate-limit'

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

// Shows product photos from the private Blob store. Only image files in the product folders are served.
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  // Vercel keeps copies of the photos, so only new ones come this far. Nobody needs more than this in a minute.
  const wait = countRequest(`photos:${visitorKey(request.headers)}`, 1200, 60_000)
  if (wait) return new Response('Please wait a moment', { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(wait) } })
  let pathname = (await params).path.join('/')
  try { pathname = decodeURIComponent(pathname) } catch { return new Response('Not found', { status: 404 }) }
  if (!isPhotoPath(pathname)) return new Response('Not found', { status: 404 })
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
