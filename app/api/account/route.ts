import { cleanItems, isGoogleLoginOn } from '@/lib/account'
import { getCachedProducts } from '@/lib/product-search'
import { canOrder, toCard, type CardProduct } from '@/lib/product-types'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } }

async function signedIn() {
  if (!isGoogleLoginOn()) return null
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  return error || !data.user ? null : { supabase, user: data.user }
}

/** Who is signed in, and their saved cart with today's prices. "cart" is null when it could not be read. */
export async function GET() {
  try {
    const session = await signedIn()
    if (!session) return Response.json({ user: null, cart: null }, PRIVATE)
    const { supabase, user } = session
    const name = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.slice(0, 80) : ''
    const { data, error } = await supabase.from('customer_carts').select('items').eq('user_id', user.id).maybeSingle()
    let cart: { product: CardProduct; quantity: number }[] | null = null
    if (error) console.error('Saved cart could not be read', error.code)
    else {
      const catalogue = await getCachedProducts()
      cart = cleanItems(data?.items).flatMap((item) => {
        const product = catalogue.find((entry) => entry.id === item.id) || catalogue.find((entry) => entry.slug === item.slug)
        return product && canOrder(product) ? [{ product: toCard(product), quantity: item.quantity }] : []
      })
    }
    return Response.json({ user: { id: user.id, name, email: user.email || '' }, cart }, PRIVATE)
  } catch (error) {
    console.error('Account could not be read', error instanceof Error ? error.message : 'unknown error')
    return Response.json({ user: null, cart: null }, PRIVATE)
  }
}

/** Saves the cart of the signed-in customer. */
export async function PUT(request: Request) {
  const session = await signedIn().catch(() => null)
  if (!session) return Response.json({ error: 'Please sign in first.' }, { status: 401, ...PRIVATE })
  const body = await request.json().catch(() => null)
  if (!body || !Array.isArray(body.items)) return Response.json({ error: 'Invalid cart.' }, { status: 400, ...PRIVATE })
  const { error } = await session.supabase.from('customer_carts').upsert({ user_id: session.user.id, items: cleanItems(body.items), updated_at: new Date().toISOString() })
  if (error) {
    console.error('Cart could not be saved', error.code)
    return Response.json({ error: 'The cart could not be saved.' }, { status: 503, ...PRIVATE })
  }
  return Response.json({ ok: true }, PRIVATE)
}

/** Signs out on this device only. */
export async function DELETE() {
  try {
    const supabase = await createClient()
    await supabase.auth.signOut({ scope: 'local' })
  } catch { /* already signed out */ }
  return Response.json({ ok: true }, PRIVATE)
}
