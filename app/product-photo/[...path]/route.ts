import { get } from '@vercel/blob'
import { isPhotoPath } from '@/lib/product-photos'

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

// Shows product photos from the private Blob store. Only image files in the product folders are served.
export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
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
