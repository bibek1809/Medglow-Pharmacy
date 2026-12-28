import type { User } from '@supabase/supabase-js'
import { cleanItems } from '@/lib/account'
import { getAdminUser, getViewer, isAdminUser } from '@/lib/admin-auth'
import { getCachedProducts } from '@/lib/product-search'
import { canOrder } from '@/lib/product-types'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const MAX_CARTS = 100

/** The products and amounts of a cart as one text, to see if two carts are the same. */
const contents = (items: unknown) => cleanItems(items).map((item) => `${item.slug} x${item.quantity}`).sort().join('|')

const DELETED_STAYS_MS = 7 * 86_400_000 // like orders: then a cart leaves Deleted by itself

/** Where the team sees a cart. A cart that the customer changed after it was deleted is a new cart, so it waits again. */
function placeOf(row: { items: unknown; hidden_items?: unknown }, now: number): { name: 'waiting' | 'deleted' | 'gone'; at: string | null } {
  const hidden = row.hidden_items as { items?: unknown; at?: unknown; forever?: unknown } | unknown[] | null | undefined
  const mark = Array.isArray(hidden) ? { items: hidden } : hidden // the first version saved only the products
  if (!mark || typeof mark !== 'object' || contents(mark.items) !== contents(row.items)) return { name: 'waiting', at: null }
  const time = typeof mark.at === 'string' ? Date.parse(mark.at) : NaN
  if (mark.forever === true || now - time > DELETED_STAYS_MS) return { name: 'gone', at: null }
  return { name: 'deleted', at: Number.isNaN(time) ? null : new Date(time).toISOString() }
}

/** Signed-in customers who still have products in their cart, the last active first. The cart is emptied when they order. */
export async function GET(request: Request) {
  if (!(await getViewer())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const wanted = new URL(request.url).searchParams.get('status') === 'deleted' ? 'deleted' : 'waiting'
  try {
    const now = Date.now()
    const db = createAdminClient()
    const { data, error } = await db.from('customer_carts').select('*').neq('items', '[]').order('updated_at', { ascending: false }).limit(MAX_CARTS * 5)
    if (error) throw new Error(`carts ${error.code}`)
    const saved = (data || []).flatMap((row) => { const items = cleanItems(row.items), place = placeOf(row, now); return items.length && place.name === wanted ? [{ userId: String(row.user_id), items, updatedAt: String(row.updated_at), deletedAt: place.at }] : [] }).slice(0, MAX_CARTS)
    if (!saved.length) return Response.json({ carts: [] })
    const ids = saved.map((cart) => cart.userId)

    // Names, phone numbers and prices are extras: the list still opens when one of them cannot be read.
    const people = new Map<string, User>()
    for (let start = 0; start < ids.length; start += 10) {
      const found = await Promise.all(ids.slice(start, start + 10).map((id) => db.auth.admin.getUserById(id).catch(() => null)))
      for (const answer of found) if (answer?.data?.user) people.set(answer.data.user.id, answer.data.user)
    }
    const [orders, bookings, catalogue] = await Promise.all([
      db.from('website_orders').select('user_id,customer_name,customer_phone,status,created_at').in('user_id', ids).order('created_at', { ascending: false }).limit(1000),
      db.from('camp_bookings').select('user_id,phone,created_at').in('user_id', ids).order('created_at', { ascending: false }).limit(1000),
      getCachedProducts(),
    ])
    if (orders.error) console.error('Orders of the carts could not be read', orders.error.code)
    if (bookings.error) console.error('Bookings of the carts could not be read', bookings.error.code)

    const carts = saved.map(({ userId, items, updatedAt, deletedAt }) => {
      const user = people.get(userId)
      const placed = (orders.data || []).filter((order) => order.user_id === userId)
      const booked = (bookings.data || []).find((booking) => booking.user_id === userId)
      const fullName = typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.slice(0, 80) : ''
      const lines = items.map((item) => {
        const product = catalogue.find((entry) => entry.id === item.id) || catalogue.find((entry) => entry.slug === item.slug)
        return { slug: product?.slug || '', name: product?.name || item.slug.replace(/-/g, ' '), price: product?.price ?? null, quantity: item.quantity, available: Boolean(product && canOrder(product)) }
      })
      return {
        id: userId,
        name: fullName || placed[0]?.customer_name || '',
        email: user?.email || '',
        phone: String(placed[0]?.customer_phone || booked?.phone || ''),
        team: isAdminUser(user),
        orders: placed.filter((order) => order.status !== 'cancelled').length,
        lastActive: updatedAt,
        deletedAt,
        lines,
        total: lines.reduce((sum, line) => sum + (line.available ? (line.price || 0) * line.quantity : 0), 0),
      }
    })
    return Response.json({ carts })
  } catch (error) {
    console.error('Carts could not be read', error instanceof Error ? error.message : 'unknown error')
    return Response.json({ error: 'The carts could not be loaded. Please try again.' }, { status: 503 })
  }
}

const setupOrRetry = (error: { code?: string }) => Response.json({ error: ['42703', 'PGRST204'].includes(error.code || '') ? 'Deleting carts is not set up yet. Please run the script 20261226000000_deleted_orders.sql in Supabase first.' : 'The cart could not be changed. Please try again.' }, { status: 503 })

/** PATCH brings a cart back. DELETE moves it to Deleted, or with "forever" takes it out of Deleted for good. The customer always keeps the products. */
async function change(request: Request, action: 'restore' | 'delete') {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) return Response.json({ error: 'Invalid cart.' }, { status: 400 })
  const db = createAdminClient()
  const { data: cart, error: readError } = await db.from('customer_carts').select('*').eq('user_id', body.id).maybeSingle()
  if (readError) return setupOrRetry(readError)
  if (!cart) return Response.json({ error: 'This cart is empty now. Refresh the list.' }, { status: 409 })
  const place = placeOf(cart, Date.now())
  const forever = action === 'delete' && body.forever === true
  if (forever ? place.name !== 'deleted' : action === 'restore' && place.name !== 'deleted') return Response.json({ error: 'This cart is not in Deleted any more. Refresh the list.' }, { status: 409 })
  if (action === 'delete' && !forever && place.name !== 'waiting') return Response.json({ success: true }) // a second click
  const { error } = await db.from('customer_carts').update({ hidden_items: action === 'restore' ? null : { items: cart.items, at: new Date().toISOString(), forever } }).eq('user_id', body.id)
  return error ? setupOrRetry(error) : Response.json({ success: true })
}

export const PATCH = (request: Request) => change(request, 'restore')
export const DELETE = (request: Request) => change(request, 'delete')
