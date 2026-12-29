import { getAdminUser, getProductEditor, getViewer } from '@/lib/admin-auth'
import { getProducts } from '@/lib/products'
import { refreshProducts } from '@/lib/refresh-website'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

const departments = new Set(['skincare', 'baby-care'])

async function isAdmin() {
  return Boolean(await getAdminUser())
}

function text(value: unknown, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

function isAllowedImage(image: string) {
  if (!image) return true
  if (image.startsWith('/')) return !image.startsWith('//') && !image.includes('..')
  try {
    const url = new URL(image)
    const configuredHosts = (process.env.BLOB_HOSTS || '').split(',').map((host) => host.trim()).filter(Boolean)
    return url.protocol === 'https:' && (url.hostname === 'cdn.corenexis.com' || url.hostname.endsWith('.public.blob.vercel-storage.com') || configuredHosts.includes(url.hostname))
  } catch {
    return false
  }
}

function validateProduct(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  const name = text(input.name, 200)
  const brand = text(input.brand, 120)
  const slug = text(input.slug, 180).toLowerCase()
  const department = String(input.department || '').trim()
  const category = text(input.category, 180)
  const description = text(input.description, 4000)
  const keyIngredients = text(input.keyIngredients, 2000)
  const size = text(input.size, 120)
  const howToUse = text(input.howToUse, 2000)
  const image = text(input.image, 1000)
  const currency = text(input.currency || 'NPR', 3).toUpperCase()
  const externalId = text(input.externalId, 120) || null
  const posCodes = text(input.posCodes, 1000)
  const price = input.price === '' || input.price === null || input.price === undefined ? null : Number(input.price)
  const tags = Array.isArray(input.tags) ? input.tags.filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.trim().slice(0, 40)).filter(Boolean).slice(0, 20) : []

  if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !departments.has(department) || category.length > 180 || !/^[A-Z]{3}$/.test(currency) || !isAllowedImage(image) || (price !== null && (!Number.isFinite(price) || price < 0))) return null

  return {
    external_id: externalId,
    slug,
    name,
    brand,
    category: department,
    subcategory: category,
    key_ingredients: keyIngredients,
    size,
    description,
    how_to_use: howToUse,
    image,
    price,
    currency,
    in_stock: input.inStock !== false,
    pos_codes: posCodes,
    featured: input.featured === true,
    tags,
  }
}

/** What part-time employees can change. Prices, the home page, POS codes, web addresses, new products and deleting stay with the admins. */
const PART_TIME_FIELDS = ['name', 'brand', 'category', 'subcategory', 'key_ingredients', 'size', 'description', 'how_to_use', 'image', 'in_stock'] as const
function onlyDetails(product: NonNullable<ReturnType<typeof validateProduct>>) {
  return Object.fromEntries(PART_TIME_FIELDS.map((key) => [key, product[key]]))
}

function quickChange(body: Record<string, unknown>) {
  const change: { image?: string; in_stock?: boolean } = {}
  if (typeof body.image === 'string' && body.image.length <= 1000 && isAllowedImage(body.image)) change.image = body.image
  if (typeof body.inStock === 'boolean') change.in_stock = body.inStock
  return Object.keys(change).length ? change : null
}

function serializeProduct(row: Record<string, unknown>) {
  return {
    id: row.id,
    externalId: row.external_id || '',
    slug: row.slug,
    name: row.name,
    brand: row.brand,
    department: row.category,
    category: row.subcategory,
    keyIngredients: row.key_ingredients,
    size: row.size,
    description: row.description,
    howToUse: row.how_to_use,
    image: row.image,
    price: row.price === null ? null : Number(row.price),
    currency: row.currency,
    inStock: row.in_stock,
    posCodes: row.pos_codes,
    featured: row.featured,
    details: row.details || {},
  }
}

export async function GET() {
  if (!(await getViewer())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  // Supabase returns at most 1000 rows at a time.
  const data: unknown[] = []
  for (let from = 0; ; from += 1000) {
    const { data: rows, error } = await createAdminClient().from('catalog_products').select('*').order('name').order('id').range(from, from + 999)
    if (error) return Response.json({ error: 'Unable to load products. Has the product table been created in Supabase?' }, { status: 503 })
    data.push(...(rows || []))
    if (!rows || rows.length < 1000) break
  }
  // The website also finds photos in storage by their file name, so the admin sees the same picture as the customers.
  const photos = new Map<string, string>()
  for (const product of await getProducts()) photos.set(product.slug, product.image)
  return Response.json({ products: data.map((row) => { const product = serializeProduct(row as Record<string, unknown>); return { ...product, photo: photos.get(String(product.slug)) ?? product.image } }) })
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const product = validateProduct(await request.json().catch(() => null))
  if (!product) return Response.json({ error: 'Check the product details, category, price and image URL.' }, { status: 400 })
  const { data, error } = await createAdminClient().from('catalog_products').insert(product).select('*').single()
  if (error) return Response.json({ error: error.code === '23505' ? 'That product slug or source ID is already in use.' : 'Unable to save product.' }, { status: error.code === '23505' ? 409 : 503 })
  refreshProducts([data])
  return Response.json({ product: serializeProduct(data as Record<string, unknown>) }, { status: 201 })
}

export async function PATCH(request: Request) {
  const editor = await getProductEditor()
  if (!editor) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) return Response.json({ error: 'Invalid product id.' }, { status: 400 })
  // One tap in the list changes only the photo or the stock, so it never undoes what a colleague changed at the same time.
  const quick = 'name' in body ? null : quickChange(body)
  const full = quick ? null : validateProduct(body)
  const product = quick || (full && !editor.admin ? onlyDetails(full) : full)
  if (!product) return Response.json({ error: 'Check the product details, category, price and image URL.' }, { status: 400 })
  const { data: before } = await createAdminClient().from('catalog_products').select('slug,subcategory,brand').eq('id', body.id).maybeSingle()
  const { data, error } = await createAdminClient().from('catalog_products').update({ ...product, updated_at: new Date().toISOString() }).eq('id', body.id).select('id,slug,subcategory,brand')
  if (error) return Response.json({ error: error.code === '23505' ? 'That product slug or source ID is already in use.' : 'Unable to update product.' }, { status: error.code === '23505' ? 409 : 503 })
  if (!data?.length) return Response.json({ error: 'This product was deleted by someone else. Refresh the page.' }, { status: 409 })
  refreshProducts([...(before ? [before] : []), ...data])
  return Response.json({ success: true })
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) return Response.json({ error: 'Invalid product id.' }, { status: 400 })
  const { data, error } = await createAdminClient().from('catalog_products').delete().eq('id', body.id).select('slug,subcategory,brand')
  if (error) return Response.json({ error: 'Unable to delete product.' }, { status: 503 })
  refreshProducts(data || [])
  return Response.json({ success: true })
}
