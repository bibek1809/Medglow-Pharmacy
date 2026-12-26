import { getAdminUser } from '@/lib/admin-auth'
import { listFiles } from '@/lib/photo-store'
import { isBundledPhoto, isPhotoPath, parsePhotoName, photoKey, photoUrl } from '@/lib/product-photos'
import { products } from '@/lib/products'
import { refreshWebsite } from '@/lib/refresh-website'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { isRetiredPhoto } from '@/lib/stored-photos'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Photo = { pathname: string; etag: string; open: boolean }

// Links every photo in the "products" folder of the storage to the product whose name matches the file name.
export async function POST(request: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })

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
  try {
    for (const { pathname, etag, size } of await listFiles('products/')) {
      if (isRetiredPhoto(pathname, size)) continue
      const { slug: fileName, open } = parsePhotoName(pathname)
      const slug = slugByKey.get(photoKey(fileName)) || fileName
      if (open && !credited.has(slug)) continue // an open photo that is no longer used on the website
      if (!isPhotoPath(pathname) || !slugs.has(slug)) { unmatched.push(pathname); continue }
      const known = photos.get(slug)
      // The shop's own photo always beats an Open Beauty Facts photo.
      if (!known || (known.open && !open)) photos.set(slug, { pathname, etag, open })
    }
  } catch (listError) {
    console.error('Photo list failed', listError)
    return Response.json({ error: 'The photo storage did not answer. Please try again.' }, { status: 503 })
  }
  // An empty folder is more likely a problem than a wish to take every photo off the website.
  if (!photos.size) return Response.json({ error: 'There are no product photos in the storage. Nothing was changed.' }, { status: 409 })

  const changes: { id: string; slug: string; image: string }[] = []
  for (const row of rows) {
    const photo = photos.get(String(row.slug))
    const current = String(row.image || '')
    const fromFolder = isBundledPhoto(current) || current.startsWith('/product-photo/products/')
    // Keep a photo that was chosen for this product in the admin panel.
    if (current && !fromFolder) continue
    const image = photo ? photoUrl(photo.pathname, photo.etag) : ''
    if (image !== current) changes.push({ id: String(row.id), slug: String(row.slug), image })
  }
  const failed: string[] = []
  let linked = 0
  for (let start = 0; start < changes.length; start += 20) {
    await Promise.all(changes.slice(start, start + 20).map(async (change) => {
      const { error: updateError } = await db.from('catalog_products').update({ image: change.image, updated_at: new Date().toISOString() }).eq('id', change.id)
      if (updateError) failed.push(change.slug)
      else linked += 1
    }))
  }

  refreshWebsite()
  return Response.json({ linked, photos: photos.size, failed, unmatched })
}
