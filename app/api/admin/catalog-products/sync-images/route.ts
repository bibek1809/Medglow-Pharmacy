import { list, put } from '@vercel/blob'
import { isRetiredPhoto } from '@/lib/blob-photos'
import { getAdminUser } from '@/lib/admin-auth'
import { isBlobConfigured, isBundledPhoto, isPhotoPath, needsPhotoCredit, OPEN_PHOTO_SUFFIX, parsePhotoName, photoKey, photoUrl } from '@/lib/product-photos'
import { products } from '@/lib/products'
import { refreshWebsite } from '@/lib/refresh-website'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Photo = { pathname: string; etag: string; open: boolean }

// 1. Copies bundled photos to the private Blob store if they are not there yet.
// 2. Links every photo in the "products" folder to the product whose slug matches the file name,
//    including files uploaded by hand on the Vercel dashboard.
export async function POST(request: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!isBlobConfigured()) return Response.json({ error: 'The Blob store is not connected to this project in Vercel.' }, { status: 503 })

  const db = createAdminClient()
  const { data: rows, error } = await db.from('catalog_products').select('id,slug,name,image')
  if (error) return Response.json({ error: 'Could not read the catalogue.' }, { status: 503 })
  if (!rows?.length) return Response.json({ error: 'The catalogue is empty. Press "Add the MedGlow product list" first.' }, { status: 409 })

  const photos = new Map<string, Photo>()
  const unmatched: string[] = []
  const slugs = new Set(rows.map((row) => String(row.slug)))
  // A file may be named like the product instead of its web address.
  const slugByKey = new Map<string, string>()
  for (const row of rows) slugByKey.set(photoKey(String(row.name)), String(row.slug))
  for (const row of rows) slugByKey.set(photoKey(String(row.slug)), String(row.slug))
  const credited = new Set(products.filter((product) => product.imageSource).map((product) => product.slug))
  const remember = (pathname: string, etag: string) => {
    const { slug: fileName, open } = parsePhotoName(pathname)
    const slug = slugByKey.get(photoKey(fileName)) || fileName
    if (open && !credited.has(slug)) return // an open photo that is no longer used on the website
    if (!isPhotoPath(pathname) || !slugs.has(slug)) { unmatched.push(pathname); return }
    const known = photos.get(slug)
    // The shop's own photo always beats an Open Beauty Facts photo.
    if (!known || (known.open && !open)) photos.set(slug, { pathname, etag, open })
  }

  try {
    let cursor: string | undefined
    do {
      const page = await list({ prefix: 'products/', cursor, limit: 1000 })
      for (const blob of page.blobs) if (!blob.pathname.endsWith('/') && !isRetiredPhoto(blob.pathname, blob.size)) remember(blob.pathname, blob.etag)
      cursor = page.hasMore ? page.cursor : undefined
    } while (cursor)
  } catch (listError) {
    console.error('Blob list failed', listError)
    return Response.json({ error: 'Could not open the Blob store. Check that it is connected to this project, then redeploy.' }, { status: 503 })
  }

  const origin = new URL(request.url).origin
  const failed: string[] = []
  let uploaded = 0
  for (const product of products) {
    if (!isBundledPhoto(product.image) || !slugs.has(product.slug) || photos.has(product.slug)) continue
    try {
      const file = await fetch(`${origin}${product.image}`, { cache: 'no-store' })
      if (!file.ok || !file.headers.get('content-type')?.startsWith('image/')) throw new Error(`HTTP ${file.status}`)
      const blob = await put(`products/${product.slug}${needsPhotoCredit(product.image) ? OPEN_PHOTO_SUFFIX : ''}.jpg`, await file.arrayBuffer(), { access: 'private', contentType: 'image/jpeg', addRandomSuffix: false, allowOverwrite: true })
      remember(blob.pathname, blob.etag)
      uploaded += 1
    } catch (uploadError) {
      console.error('Photo upload failed', product.slug, uploadError)
      failed.push(product.name)
    }
  }

  const changes: { id: string; slug: string; image: string }[] = []
  for (const row of rows) {
    const photo = photos.get(String(row.slug))
    const current = String(row.image || '')
    if (!photo) {
      // The photo was deleted from Blob or from the website: clear the old link.
      if (isBundledPhoto(current) || current.startsWith('/product-photo/products/')) changes.push({ id: String(row.id), slug: String(row.slug), image: '' })
      continue
    }
    // Keep a photo that was chosen for this product in the admin panel.
    if (current && !isBundledPhoto(current) && !current.startsWith('/product-photo/products/')) continue
    const image = photoUrl(photo.pathname, photo.etag)
    if (image !== current) changes.push({ id: String(row.id), slug: String(row.slug), image })
  }
  let linked = 0
  for (let start = 0; start < changes.length; start += 20) {
    await Promise.all(changes.slice(start, start + 20).map(async (change) => {
      const { error: updateError } = await db.from('catalog_products').update({ image: change.image, updated_at: new Date().toISOString() }).eq('id', change.id)
      if (updateError) failed.push(change.slug)
      else linked += 1
    }))
  }

  refreshWebsite()
  return Response.json({ uploaded, linked, photos: photos.size, failed, unmatched })
}
