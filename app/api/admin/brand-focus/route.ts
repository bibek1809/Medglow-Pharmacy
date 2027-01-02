import { revalidatePath } from 'next/cache'
import { getAdminUser, getViewer } from '@/lib/admin-auth'
import { readFocusBrands, saveFocusBrands } from '@/lib/brand-focus'
import { getBrandCollections } from '@/lib/collections'
import { getProducts } from '@/lib/products'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

export const dynamic = 'force-dynamic'
const denied = () => Response.json({ error: 'Admin access required' }, { status: 403 })

/** Every brand with its own page, and the chosen ones in their order. */
export async function GET() {
  if (!(await getViewer())) return denied()
  try {
    const brands = getBrandCollections(await getProducts()).map(({ slug, name, products }) => ({ slug, name, count: products.length }))
    return Response.json({ brands, focus: await readFocusBrands() }, { headers: { 'Cache-Control': 'no-store' } })
  } catch { return Response.json({ error: 'The chosen brands could not be loaded. Please try again.' }, { status: 503 }) }
}

export async function PUT(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null), known = new Set(getBrandCollections(await getProducts()).map(({ slug }) => slug))
  if (!Array.isArray(body?.focus)) return Response.json({ error: 'Invalid request.' }, { status: 400 })
  try {
    const focus = await saveFocusBrands(body.focus.filter((slug: unknown) => known.has(String(slug))))
    revalidatePath('/')
    return Response.json({ focus })
  } catch { return Response.json({ error: 'This could not be saved. Please try again.' }, { status: 503 }) }
}
