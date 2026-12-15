import { utils, read } from 'xlsx'
import { createAdminClient, createClient } from '@/lib/supabase/server'
import { products as bundledProducts } from '@/lib/products'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

const ADMIN_EMAIL = process.env.SUPABASE_ADMIN_EMAIL ?? 'pharmacymedglow@gmail.com'
const validDepartments = new Set(['skincare', 'baby-care'])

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
  const rawDepartment = String(get('department', 'departmentname') || '').trim()
  const rawCategory = String(get('category', 'subcategory', 'type') || '').trim()
  const normalizeDepartment = (value: string) => {
    const token = value.toLowerCase().replace(/[^a-z0-9]+/g, '')
    if (token === 'babycare') return 'baby-care'
    if (token === 'skincare') return 'skincare'
    return validDepartments.has(token) ? token : ''
  }
  const mappedDepartment = normalizeDepartment(rawDepartment)
  const categoryDepartment = normalizeDepartment(rawCategory)
  const department = mappedDepartment || categoryDepartment || 'skincare'
  const category = mappedDepartment ? rawCategory : categoryDepartment ? '' : rawCategory
  const externalId = String(get('id', 'externalid', 'sourceid') || '').trim()
  const description = String(get('description', 'details') || '').trim()
  const keyIngredients = String(get('keyingredients', 'ingredients') || '').trim()
  const size = String(get('size', 'volume', 'weight') || '').trim()
  const howToUse = String(get('howtouse', 'usage', 'directions') || '').trim()
  const image = String(get('image', 'imageurl', 'photourl', 'logourl') || '').trim()
  const currency = String(get('currency') || 'NPR').trim().toUpperCase()
  const posCodes = String(get('poscodes', 'poscode', 'sku') || '').trim()
  const priceRaw = get('price', 'saleprice')
  const price = priceRaw == null || String(priceRaw).trim() === '' ? null : Number(String(priceRaw).replace(/,/g, ''))
  const rawStock = String(get('instock', 'available', 'stock') ?? 'true').toLowerCase()
  const inStock = typeof get('instock', 'available', 'stock') === 'boolean'
    ? get('instock', 'available', 'stock') === true
    : !['false', 'no', '0', 'out of stock', 'unavailable'].includes(rawStock)
  const featured = ['true', 'yes', '1'].includes(String(get('featured', 'highlight') || '').toLowerCase())
  const tags = String(get('tags', 'keywords') || '').split(/[|;]/).map((tag) => tag.trim()).filter(Boolean).slice(0, 20)

  if (!name || name.length > 200 || slug.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !validDepartments.has(department) || brand.length > 120 || category.length > 180 || externalId.length > 120 || description.length > 4000 || keyIngredients.length > 2000 || size.length > 120 || howToUse.length > 2000 || image.length > 1000 || !isAllowedImage(image) || !/^[A-Z]{3}$/.test(currency) || posCodes.length > 1000 || (price !== null && (!Number.isFinite(price) || price < 0))) return null

  return {
    external_id: externalId || null,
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
    in_stock: inStock,
    pos_codes: posCodes,
    featured,
    tags,
  }
}

export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const form = await request.formData()
  const bundledSource = form.get('source') === 'bundled-json'
  const file = form.get('file')
  if (!bundledSource && (!(file instanceof File) || file.size < 1 || file.size > 2_000_000 || !/\.(csv|xlsx)$/i.test(file.name))) return Response.json({ error: 'Choose a CSV or XLSX file up to 2 MB.' }, { status: 400 })
  try {
    let rows: Record<string, unknown>[]
    if (bundledSource) {
      rows = bundledProducts.map((product) => ({
        id: product.externalId || product.id,
        slug: product.slug,
        name: product.name,
        brand: product.brand,
        department: product.department,
        category: product.category,
        keyIngredients: product.keyIngredients,
        size: product.size,
        price: product.price,
        currency: product.currency,
        inStock: product.inStock,
        description: product.description,
        howToUse: product.howToUse,
        image: product.image,
        posCodes: product.posCodes,
        featured: product.featured,
      }))
    } else {
      const upload = file as File
      const buffer = Buffer.from(await upload.arrayBuffer())
      if (/\.xlsx$/i.test(upload.name)) {
        const workbook = read(buffer, { cellDates: false })
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]]
        if (!firstSheet) return Response.json({ error: 'The workbook has no sheets.' }, { status: 400 })
        rows = utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' })
      } else {
        const [header, ...body] = csvRows(buffer.toString('utf8'))
        const headers = (header || []).map((value) => value.replace(/^\uFEFF/, '').trim())
        rows = body.map((values) => Object.fromEntries(headers.map((name, index) => [name, values[index] ?? ''])))
      }
    }
    if (rows.length > 1000) return Response.json({ error: 'Import is limited to 1,000 products at a time.' }, { status: 400 })
    const normalized = rows.map(normalizeRow)
    const products = normalized.filter((item): item is NonNullable<typeof item> => item !== null)
    if (!products.length) return Response.json({ error: 'No valid products found. Include name, department, category and price columns.' }, { status: 400 })
    const duplicateSlug = products.find((item, index) => products.findIndex((candidate) => candidate.slug === item.slug) !== index)
    if (duplicateSlug) return Response.json({ error: `Duplicate product slug in file: ${duplicateSlug.slug}` }, { status: 400 })
    const duplicateId = products.find((item, index) => item.external_id && products.findIndex((candidate) => candidate.external_id === item.external_id) !== index)
    if (duplicateId) return Response.json({ error: `Duplicate product ID in file: ${duplicateId.external_id}` }, { status: 400 })
    const { data, error } = await createAdminClient().from('catalog_products').upsert(products, { onConflict: 'slug' }).select('id')
    if (error) return Response.json({ error: 'Product import could not be saved. Please try again.' }, { status: 503 })
    return Response.json({ imported: data?.length ?? products.length, rejected: rows.length - products.length })
  } catch {
    return Response.json({ error: 'Unable to read this product file.' }, { status: 400 })
  }
}
