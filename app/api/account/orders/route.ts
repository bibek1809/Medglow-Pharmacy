import { getCustomer } from '@/lib/customer'
import { STATUS_LABELS, type OrderItem, type OrderRow, type OrderStatus } from '@/lib/orders'
import { getCachedProducts } from '@/lib/product-search'
import { canOrder, toCard } from '@/lib/product-types'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } }

/** The orders that the signed-in customer placed, newest first, with the products they can order again today. */
export async function GET() {
  const customer = await getCustomer()
  if (!customer) return Response.json({ error: 'Please sign in first.' }, { status: 401, ...PRIVATE })
  try {
    const { data, error } = await createAdminClient().from('website_orders').select('*').eq('user_id', customer.user.id).order('created_at', { ascending: false }).limit(30)
    if (error) throw new Error(error.code)
    const catalogue = await getCachedProducts()
    // An order the team removed is gone here too. A finished one stays in the customer's history.
    const orders = ((data || []) as OrderRow[]).filter((order) => !order.deleted_at || ['delivered', 'cancelled'].includes(order.status)).map((order) => {
      const items = (Array.isArray(order.items) ? order.items : []) as OrderItem[]
      return {
        number: order.order_number,
        status: order.status,
        statusLabel: STATUS_LABELS[order.status as OrderStatus] || order.status,
        subtotal: Number(order.subtotal),
        date: order.created_at,
        items: items.map((item) => ({ name: item.name, quantity: item.quantity })),
        again: items.flatMap((item) => {
          const product = catalogue.find((entry) => entry.id === item.id) || catalogue.find((entry) => entry.slug === item.slug)
          return product && canOrder(product) ? [{ product: toCard(product), quantity: item.quantity }] : []
        }),
      }
    })
    return Response.json({ orders }, PRIVATE)
  } catch (error) {
    console.error('Customer orders could not be read', error instanceof Error ? error.message : 'unknown error')
    return Response.json({ error: 'Your orders could not be loaded. Please try again.' }, { status: 503, ...PRIVATE })
  }
}
