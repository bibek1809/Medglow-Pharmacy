import type { User } from '@supabase/supabase-js'
import { cleanItems } from '@/lib/account'
import { getAdminUser, isAdminUser } from '@/lib/admin-auth'
import { getCachedProducts } from '@/lib/product-search'
import { canOrder } from '@/lib/product-types'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const MAX_CARTS = 100

/** Signed-in customers who still have products in their cart, the last active first. The cart is emptied when they order. */
export async function GET() {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  try {
    const db = createAdminClient()
    const { data, error } = await db.from('customer_carts').select('user_id,items,updated_at').neq('items', '[]').order('updated_at', { ascending: false }).limit(MAX_CARTS)
    if (error) throw new Error(`carts ${error.code}`)
    const saved = (data || []).flatMap((row) => { const items = cleanItems(row.items); return items.length ? [{ userId: String(row.user_id), items, updatedAt: String(row.updated_at) }] : [] })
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

    const carts = saved.map(({ userId, items, updatedAt }) => {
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
