import { after } from 'next/server'
import { getCustomer } from '@/lib/customer'
import { orderChannel } from '@/lib/order-channel'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { formatRs, mailOrderTeam, STATUS_LABELS, type OrderItem, type OrderRow, type OrderStatus } from '@/lib/orders'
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
        deliveryCharge: order.delivery_charge ?? null,
        date: order.created_at,
        // Until somebody of the team takes the order, the customer can cancel it here.
        mayCancel: order.status === 'received' && !order.claimed_by_phone,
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

/** An own order was opened in WhatsApp, so the team answers there. With `channel: 'website'` the customer asks for a call instead. */
export async function PATCH(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Please use the MedGlow website.' }, { status: 403, ...PRIVATE })
  const customer = await getCustomer()
  if (!customer) return Response.json({ error: 'Please sign in first.' }, { status: 401, ...PRIVATE })
  const body = await request.json().catch(() => null)
  const number = typeof body?.number === 'string' ? body.number.slice(0, 40) : ''
  const channel = body?.channel === 'website' ? 'website' : 'whatsapp'
  const db = createAdminClient()
  // The team may change the order in this very moment, so it is read again when that happens.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: order, error } = await db.from('website_orders').select('*').eq('order_number', number).eq('user_id', customer.user.id).maybeSingle()
    if (error) break
    if (!order || order.deleted_at) return Response.json({ error: 'This order was not found.' }, { status: 404, ...PRIVATE })
    if (['cancelled', 'delivered'].includes(order.status) || orderChannel(order.status_history) === channel) return Response.json({ success: true }, PRIVATE)
    if ((order.status_history || []).filter((entry: { by?: string }) => entry.by === 'customer').length >= 10) return Response.json({ error: 'Please call us about this order.' }, { status: 429, ...PRIVATE })
    const now = new Date().toISOString()
    const { data: done, error: saveError } = await db.from('website_orders')
      .update({ status_history: [...(order.status_history || []), { status: channel, at: now, by: 'customer' }], updated_at: now })
      .eq('id', order.id).eq('updated_at', order.updated_at).select('id')
    if (saveError) break
    if (done?.length) return Response.json({ success: true }, PRIVATE)
  }
  return Response.json({ error: 'This could not be saved.' }, { status: 503, ...PRIVATE })
}

/** The customer cancels an own order that nobody has accepted yet. */
export async function DELETE(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Please cancel the order from the MedGlow website.' }, { status: 403, ...PRIVATE })
  const customer = await getCustomer()
  if (!customer) return Response.json({ error: 'Please sign in first.' }, { status: 401, ...PRIVATE })
  const body = await request.json().catch(() => null)
  const number = typeof body?.number === 'string' ? body.number.slice(0, 40) : ''
  const db = createAdminClient(), failed = () => Response.json({ error: 'The order could not be cancelled. Please try again, or call us.' }, { status: 503, ...PRIVATE })
  const { data: order, error } = await db.from('website_orders').select('*').eq('order_number', number).eq('user_id', customer.user.id).maybeSingle()
  if (error) return failed()
  if (!order || (order.deleted_at && order.status !== 'cancelled')) return Response.json({ error: 'This order was not found.' }, { status: 404, ...PRIVATE })
  if (order.status === 'cancelled') return Response.json({ success: true }, PRIVATE)
  const now = new Date().toISOString()
  // The database checks again: the team may accept the order in this very moment.
  const { data: done, error: saveError } = await db.from('website_orders')
    .update({ status: 'cancelled', status_history: [...(order.status_history || []), { status: 'cancelled', at: now, by: 'customer' }], updated_at: now })
    .eq('id', order.id).eq('status', 'received').is('claimed_by_phone', null).is('deleted_at', null).select('id')
  if (saveError) return failed()
  if (!done?.length) return Response.json({ error: 'Our team is already working on this order. Please call or message us to change it.' }, { status: 409, ...PRIVATE })
  // The team only has to hear about it when it already heard about the order.
  const known = orderChannel(order.status_history) === 'whatsapp' || (order.status_history || []).some((entry: { status: string }) => entry.status === 'mailed')
  if (known) after(() => mailOrderTeam({ subject: `Order ${order.order_number} was cancelled by the customer`, text: `${order.customer_name} (+${order.customer_phone}) cancelled order ${order.order_number}, ${formatRs(Number(order.subtotal))}. Please do not send it.` }).catch(() => false))
  return Response.json({ success: true }, PRIVATE)
}
