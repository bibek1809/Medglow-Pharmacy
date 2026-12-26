import { isPhotoWorkflow } from '@/lib/github-login'
import { imageType } from '@/lib/image-type'
import { linkPhotos } from '@/lib/link-photos'
import { deleteFile, listFiles, saveFile } from '@/lib/photo-store'
import { OPEN_PHOTO_SUFFIX, parsePhotoName, photoKey } from '@/lib/product-photos'
import { products } from '@/lib/products'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_BYTES = 4 * 1024 * 1024
const no = (error: string, status: number) => Response.json({ error }, { status })

// Used by .github/workflows/new-photos.yml: a photo that is pushed to public/products goes to the photo storage.
//   POST with a photo and its file name in X-Photo-Name: saves it
//   PUT: shows the saved photos on the website (once, at the end)
async function allowed(request: Request) {
  try { return (await isPhotoWorkflow(request)) ? null : no('Not allowed.', 403) } catch (error) {
    console.error('GitHub pass could not be checked', error instanceof Error ? error.message : 'unknown error')
    return no('GitHub did not answer. Please try again.', 503)
  }
}

export async function POST(request: Request) {
  const refused = await allowed(request)
  if (refused) return refused
  if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) return no('The photo is bigger than 4 MB.', 413)
  let name = ''
  try { name = decodeURIComponent(request.headers.get('x-photo-name') || '') } catch { /* no name */ }
  const { slug: fileName, open } = parsePhotoName(name)
  const key = photoKey(fileName)
  if (!key) return no('The photo has no name.', 400)
  const photo = await request.arrayBuffer()
  if (photo.byteLength > MAX_BYTES) return no('The photo is bigger than 4 MB.', 413)
  const kind = imageType(photo)
  if (!kind) return no('This is not a real JPEG, PNG or WebP photo.', 400)

  const { data: rows, error } = await createAdminClient().from('catalog_products').select('slug,name,image')
  if (error || !rows?.length) return no('The product list could not be read. Please try again.', 503)
  const product = rows.find((row) => photoKey(String(row.slug)) === key) || rows.find((row) => photoKey(String(row.name)) === key)
  if (!product) return no('No product has this name. Name the file like the web address of the product.', 422)
  const slug = String(product.slug)
  if (open && !products.some((item) => item.slug === slug && item.imageSource)) return no('This open photo has no credit in the product list, so it cannot be shown.', 422)

  try {
    const base = `products/${slug}${open ? OPEN_PHOTO_SUFFIX : ''}`
    const pathname = `${base}.${kind.extension}`
    await saveFile(pathname, photo, kind.type)
    // The same photo with another ending would hide the new one.
    const older = (await listFiles('products/')).filter((file) => file.pathname !== pathname && file.pathname.replace(/\.[^.]+$/, '') === base)
    for (const file of older) await deleteFile(file.pathname)
    const chosen = String(product.image || '').startsWith('/product-photo/catalog/')
    return Response.json({ saved: slug, note: chosen ? 'Saved, but this product keeps the photo that was chosen in Admin.' : undefined })
  } catch (saveError) {
    console.error('Photo from GitHub was not saved', saveError instanceof Error ? saveError.message : 'unknown error')
    return no('The photo storage did not answer. Please try again.', 503)
  }
}

export async function PUT(request: Request) {
  return (await allowed(request)) || linkPhotos()
}
