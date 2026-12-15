import { createAdminClient, createClient } from '@/lib/supabase/server'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

const ADMIN_EMAIL = process.env.SUPABASE_ADMIN_EMAIL ?? 'pharmacymedglow@gmail.com'
const categories = new Set(['skincare', 'baby-care', 'wellness', 'personal-care'])

async function isAdmin() {
  const { data, error } = await (await createClient()).auth.getUser()
  const user = data.user
  return !error && !!user && (user.email === ADMIN_EMAIL || user.app_metadata?.is_admin === true)
}

function validateProduct(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const input = value as Record<string, unknown>
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const brand = typeof input.brand === 'string' ? input.brand.trim() : ''
  const slug = typeof input.slug === 'string' ? input.slug.trim().toLowerCase() : ''
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  const image = typeof input.image === 'string' ? input.image.trim() : ''
  const category = input.category
  const price = input.price === '' || input.price === null || input.price === undefined ? null : Number(input.price)
  const compareAtPrice = input.compareAtPrice === '' || input.compareAtPrice === null || input.compareAtPrice === undefined ? null : Number(input.compareAtPrice)
  const tags = Array.isArray(input.tags) ? input.tags.filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.trim().slice(0, 40)).filter(Boolean).slice(0, 20) : []
  if (!name || name.length > 200 || !brand || brand.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180 || !categories.has(String(category)) || description.length > 4000 || image.length > 1000 || (price !== null && (!Number.isFinite(price) || price < 0)) || (compareAtPrice !== null && (!Number.isFinite(compareAtPrice) || compareAtPrice < 0))) return null
  if (image && image.startsWith('/') && (image.startsWith('//') || image.includes('..'))) return null
  if (image && !image.startsWith('/')) {
    try {
      const parsed = new URL(image)
      const configuredHosts = (process.env.BLOB_HOSTS || '').split(',').map((host) => host.trim()).filter(Boolean)
      const trustedImageHost = parsed.hostname === 'cdn.corenexis.com' || parsed.hostname.endsWith('.public.blob.vercel-storage.com') || configuredHosts.includes(parsed.hostname)
      if (parsed.protocol !== 'https:' || !trustedImageHost) return null
    } catch {
      return null
    }
  }
  return { slug, name, brand, category, description, image, price, compare_at_price: compareAtPrice, in_stock: input.inStock !== false, featured: input.featured === true, tags }
}

export async function GET() {
  if (!(await isAdmin())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const { data, error } = await createAdminClient().from('catalog_products').select('*').order('name')
  if (error) return Response.json({ error: 'Unable to load catalogue' }, { status: 503 })
  return Response.json({ products: data })
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  const product = validateProduct(body)
  if (!product) return Response.json({ error: 'Check the product name, brand, slug, category, price and image URL.' }, { status: 400 })
  const { data, error } = await createAdminClient().from('catalog_products').insert(product).select('*').single()
  if (error) return Response.json({ error: error.code === '23505' ? 'That product slug is already in use.' : 'Unable to save product.' }, { status: error.code === '23505' ? 409 : 503 })
  return Response.json({ product: data }, { status: 201 })
}

export async function PATCH(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) return Response.json({ error: 'Invalid product id.' }, { status: 400 })
  const product = validateProduct(body)
  if (!product) return Response.json({ error: 'Check the product name, brand, slug, category, price and image URL.' }, { status: 400 })
  const { error } = await createAdminClient().from('catalog_products').update({ ...product, updated_at: new Date().toISOString() }).eq('id', body.id)
  if (error) return Response.json({ error: error.code === '23505' ? 'That product slug is already in use.' : 'Unable to update product.' }, { status: error.code === '23505' ? 409 : 503 })
  return Response.json({ success: true })
}

export async function DELETE(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) return Response.json({ error: 'Invalid product id.' }, { status: 400 })
  const { error } = await createAdminClient().from('catalog_products').delete().eq('id', body.id)
  if (error) return Response.json({ error: 'Unable to delete product.' }, { status: 503 })
  return Response.json({ success: true })
}
