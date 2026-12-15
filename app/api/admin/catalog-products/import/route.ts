import { utils, read } from 'xlsx'
import { createAdminClient, createClient } from '@/lib/supabase/server'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

const ADMIN_EMAIL = process.env.SUPABASE_ADMIN_EMAIL ?? 'pharmacymedglow@gmail.com'
const validCategories = new Set(['skincare', 'baby-care', 'wellness', 'personal-care'])

function isAllowedImage(image: string) {
  if (!image) return true
  if (image.startsWith('/')) return !image.startsWith('//') && !image.includes('..')
  try {
    const url = new URL(image)
    const hosts = (process.env.BLOB_HOSTS || '').split(',').map((host) => host.trim()).filter(Boolean)
    return url.protocol === 'https:' && (url.hostname === 'cdn.corenexis.com' || url.hostname.endsWith('.public.blob.vercel-storage.com') || hosts.includes(url.hostname))
  } catch {
    return false
  }
}

async function isAdmin() {
  const { data, error } = await (await createClient()).auth.getUser()
  const user = data.user
  return !error && !!user && (user.email === ADMIN_EMAIL || user.app_metadata?.is_admin === true)
}

function csvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted && char === '"' && text[index + 1] === '"') { cell += '"'; index += 1 }
    else if (char === '"') quoted = !quoted
    else if (char === ',' && !quoted) { row.push(cell); cell = '' }
    else if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += char
  }
  row.push(cell)
  if (row.some((value) => value.trim())) rows.push(row)
  return rows
}

function normalizeRow(source: Record<string, unknown>) {
  const row = Object.fromEntries(Object.entries(source).map(([key, value]) => [key.trim().toLowerCase().replace(/[ _-]+/g, ''), value]))
  const get = (...keys: string[]) => keys.map((key) => row[key]).find((value) => value !== undefined && value !== null && String(value).trim() !== '')
  const name = String(get('name', 'productname', 'title') || '').trim()
  const brand = String(get('brand', 'brandname', 'manufacturer') || '').trim()
  const slug = String(get('slug', 'productslug') || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')).trim().toLowerCase()
  const category = String(get('category', 'type') || 'skincare').trim().toLowerCase().replace(/[ _]+/g, '-')
  const description = String(get('description', 'details') || '').trim()
  const image = String(get('image', 'imageurl', 'photourl', 'logourl') || '').trim()
  const priceRaw = get('price', 'saleprice')
  const compareRaw = get('compareatprice', 'originalprice', 'compareprice')
  const price = priceRaw == null || String(priceRaw).trim() === '' ? null : Number(String(priceRaw).replace(/,/g, ''))
  const compareAtPrice = compareRaw == null || String(compareRaw).trim() === '' ? null : Number(String(compareRaw).replace(/,/g, ''))
  const rawStock = String(get('instock', 'available', 'stock') ?? 'true').toLowerCase()
  const tags = String(get('tags', 'keywords') || '').split(/[|;]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 20)
  if (!name || name.length > 200 || !brand || brand.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 180 || !validCategories.has(category) || description.length > 4000 || image.length > 1000 || !isAllowedImage(image) || (price !== null && (!Number.isFinite(price) || price < 0)) || (compareAtPrice !== null && (!Number.isFinite(compareAtPrice) || compareAtPrice < 0))) return null
  return { slug, name, brand, category, description, image, price, compare_at_price: compareAtPrice, in_stock: !['false', 'no', '0', 'out of stock'].includes(rawStock), featured: ['true', 'yes', '1'].includes(String(get('featured', 'highlight') || '').toLowerCase()), tags }
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof File) || file.size < 1 || file.size > 2_000_000 || !/\.(csv|xlsx)$/i.test(file.name)) return Response.json({ error: 'Choose a CSV or XLSX file up to 2 MB.' }, { status: 400 })
  try {
    const buffer = Buffer.from(await file.arrayBuffer())
    let rows: Record<string, unknown>[]
    if (/\.xlsx$/i.test(file.name)) {
      const workbook = read(buffer, { cellDates: false })
      rows = utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]], { defval: '' })
    } else {
      const [header, ...body] = csvRows(buffer.toString('utf8'))
      const headers = (header || []).map((value) => value.replace(/^\uFEFF/, '').trim())
      rows = body.map((values) => Object.fromEntries(headers.map((name, index) => [name, values[index] ?? ''])))
    }
    if (rows.length > 500) return Response.json({ error: 'Import is limited to 500 products at a time.' }, { status: 400 })
    const normalized = rows.map(normalizeRow)
    const products = normalized.filter((item): item is NonNullable<typeof item> => item !== null)
    if (!products.length) return Response.json({ error: 'No valid products found. Include name, brand, category and price columns.' }, { status: 400 })
    const duplicate = products.find((item, index) => products.findIndex((candidate) => candidate.slug === item.slug) !== index)
    if (duplicate) return Response.json({ error: `Duplicate product slug in file: ${duplicate.slug}` }, { status: 400 })
    const { data, error } = await createAdminClient().from('catalog_products').upsert(products, { onConflict: 'slug' }).select('id')
    if (error) return Response.json({ error: 'Product import could not be saved. Please try again.' }, { status: 503 })
    return Response.json({ imported: data?.length ?? products.length, rejected: rows.length - products.length })
  } catch {
    return Response.json({ error: 'Unable to read this product file.' }, { status: 400 })
  }
}
