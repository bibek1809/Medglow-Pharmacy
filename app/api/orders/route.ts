import { createHash } from 'node:crypto'
import { after } from 'next/server'
import { isGoogleLoginOn } from '@/lib/account'
import { getProducts } from '@/lib/products'
import { getCustomer } from '@/lib/customer'
import { canOrder } from '@/lib/product-types'
import { createAdminClient } from '@/lib/supabase/server'
import { customerWhatsAppLink, dispatchOrderAlerts, mailCustomer, mailNewOrder, mailOrderNow, newOrderNumber, type OrderItem, type OrderRow } from '@/lib/orders'
import { chargeFor, openPlaces, OTHER_PLACE, placeName, NO_DELIVERY } from '@/lib/delivery-places'
import { COURIER_PLACES, getDelivery } from '@/lib/delivery-store'
import { normalizePhone, text } from '@/lib/form-input'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { isWhatsAppConfigured } from '@/lib/whatsapp'
import { formatNPR } from '@/lib/product-types'

export const dynamic = 'force-dynamic'

const DAY_MS = 86_400_000
const MAX_ORDERS_A_DAY = 10 // for one account
const sameItems = (items: OrderItem[]) => items.map((item) => `${item.slug} x${item.quantity}`).sort().join('|')

/**
 * The customer already sent these products today. They get the link to their first order, so it can still reach the team.
 * The link holds a name and an address, so an order that was only found by its phone number is never shown.
 */
function alreadyOrdered(order: OrderRow & { user_id?: string | null }, userId?: string) {
  if (!userId || order.user_id !== userId) return Response.json({ error: 'These products were already ordered today with this phone number. To change the order or add more, please call or message us.' }, { status: 409 })
  return Response.json({
    error: `You already placed this order. Its number is ${order.order_number}, so you do not need to order again. To change it or add more, please call or message us.`,
    whatsappLink: customerWhatsAppLink(order), orderNumber: order.order_number,
  }, { status: 409 })
}

export async function POST(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Please place the order from the MedGlow website.' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid order.' }, { status: 400 })

  // Honeypot field: real customers never fill it.
  if (text(body.website, 100)) return Response.json({ error: 'Invalid order.' }, { status: 400 })

  // Orders need an account. Only when sign-in itself is not available, an order can still reach the shop without one.
  const user = (await getCustomer())?.user ?? null
  if (!user && (await isGoogleLoginOn())) return Response.json({ error: 'Please sign in with Google to place your order.' }, { status: 401 })

  const name = text(body.name, 80)
  const phone = normalizePhone(body.phone)
  const area = text(body.location, 200)
  // A page that was opened before places existed sends none.
  const place = body.place === undefined ? '' : text(body.place, 12)
  const delivery = place ? await getDelivery() : null
  const known = openPlaces(COURIER_PLACES, delivery ?? NO_DELIVERY).find(([code]) => code === place)
  const location = [area, known ? placeName(known) : place === OTHER_PLACE ? 'place not in the courier list' : ''].filter(Boolean).join(' · ')
  const landmark = text(body.landmark, 200)
  const note = text(body.note, 500)
  if (name.length < 2) return Response.json({ error: 'Please enter your name.' }, { status: 400 })
  if (!phone) return Response.json({ error: 'Please enter a valid Nepali mobile number (98XXXXXXXX or 97XXXXXXXX).' }, { status: 400 })
  if (area.length < 3) return Response.json({ error: 'Please enter your delivery location (area, tole, ward).' }, { status: 400 })
  if (body.place !== undefined && !known && place !== OTHER_PLACE) return Response.json({ error: 'Please choose your nearest delivery place from the list.', placeGone: true }, { status: 400 })

  const requested = Array.isArray(body.items) ? body.items.slice(0, 50) : []
  if (!requested.length) return Response.json({ error: 'Your cart is empty.' }, { status: 400 })

  // Prices always come from the catalogue on the server, never from the browser.
  const catalogue = await getProducts()
  const byId = new Map(catalogue.map((product) => [product.id, product]))
  // Product ids change when the list is loaded into the database, so an older cart is matched by slug.
  const bySlug = new Map(catalogue.map((product) => [product.slug, product]))
  const items: OrderItem[] = []
  const soldOut: { slug: string; name: string }[] = []
  for (const entry of requested) {
    const product = byId.get(String(entry?.id ?? '')) || bySlug.get(String(entry?.slug ?? ''))
    const quantity = Math.floor(Number(entry?.quantity))
    if (items.some((item) => item.id === product?.id)) continue
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 20) return Response.json({ error: 'Please choose an amount from 1 to 20 for each product.' }, { status: 400 })
    if (!product || !canOrder(product) || product.price === null) {
      soldOut.push({ slug: text(entry?.slug, 200), name: product?.name || 'One product' })
      continue
    }
    items.push({ id: product.id, slug: product.slug, name: product.name, size: product.size, price: product.price, quantity })
  }
  // Never leave something out of an order without telling the customer.
  if (soldOut.length) return Response.json({ error: `${soldOut.map((item) => item.name).join(', ')} ${soldOut.length > 1 ? 'are' : 'is'} sold out now. Check your order and send it again without ${soldOut.length > 1 ? 'them' : 'it'}.`, soldOut: soldOut.map((item) => item.slug) }, { status: 409 })
  if (!items.length) return Response.json({ error: 'The items in your cart are no longer available. Please refresh the shop.' }, { status: 409 })
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0)
  // Nobody orders at a price they have not seen.
  if (typeof body.total === 'number' && Math.abs(body.total - subtotal) >= 1) return Response.json({
    error: `A price changed while you were shopping. The new total is ${formatNPR(subtotal)}. If that is fine for you, press the button again.`,
    prices: items.map(({ slug }) => { const product = bySlug.get(slug)!; return { slug, price: product.price, oldPrice: product.oldPrice ?? null } }),
  }, { status: 409 })

  // The charge counts only when the customer saw it. Otherwise the team tells it on the phone.
  const charge = delivery && known ? chargeFor(delivery, place, subtotal) : null
  const seen = typeof body.delivery === 'number' || body.delivery === null ? (body.delivery as number | null) : undefined
  if (delivery && known && seen !== undefined && seen !== charge) return Response.json({
    error: charge === null ? `The delivery charge to ${placeName(known)} is not fixed any more. We tell it by phone. If that is fine for you, press the button again.` : `The delivery to ${placeName(known)} costs ${charge ? formatNPR(charge) : 'nothing'} now. The new total is ${formatNPR(subtotal + charge)}. If that is fine for you, press the button again.`,
    deliveryCharge: charge,
  }, { status: 409 })
  const deliveryCharge = seen === undefined ? null : charge

  // The team gets every order in the admin page, and by email or on WhatsApp. A database problem must never lose one:
  // then the email alone brings it, and if that fails too, the customer is asked to send it on WhatsApp or to call.
  let saved: OrderRow | null = null
  try {
    const db = createAdminClient()
    const now = new Date().toISOString()
    const wanted = sameItems(items)
    const owner = user ? `user_id.eq.${user.id},customer_phone.eq.${phone}` : `customer_phone.eq.${phone}`
    const findSame = async () => {
      const { data } = await db.from('website_orders').select('*').or(owner).gte('created_at', new Date(Date.now() - DAY_MS).toISOString()).not('status', 'in', '(cancelled,delivered)').order('created_at', { ascending: false }).limit(30)
      return ((data || []) as OrderRow[]).find((order) => !order.deleted_at && sameItems(order.items) === wanted)
    }
    const before = await findSame()
    if (before) return alreadyOrdered(before, user?.id)
    // Every order alerts the team, so one account cannot send them without end.
    const recent = db.from('website_orders').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - DAY_MS).toISOString())
    const { count } = await (user ? recent.eq('user_id', user.id) : recent.eq('customer_phone', phone))
    if ((count ?? 0) >= MAX_ORDERS_A_DAY) return Response.json({ error: 'You placed many orders today. To order more, please call or message us.' }, { status: 429 })
    // The database refuses a second order with the same key, also when the button is pressed on two devices at once.
    const nepalDay = new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10)
    const once_key = createHash('sha256').update(`${user?.id || phone}|${nepalDay}|${wanted}`).digest('hex')
    let withCharge = true
    for (let attempt = 0; attempt < 4 && !saved; attempt += 1) {
      const { data, error } = await db.from('website_orders').insert({
        order_number: newOrderNumber(),
        customer_name: name,
        customer_phone: phone,
        location,
        landmark,
        note,
        payment_method: 'whatsapp',
        items,
        subtotal,
        ...(withCharge ? { delivery_charge: deliveryCharge } : {}),
        // Saved together with the order: a customer who goes to WhatsApp may never come back to this page.
        status_history: [{ status: 'received', at: now }, ...(user && body.channel === 'whatsapp' ? [{ status: 'whatsapp', at: now, by: 'customer' }] : [])],
        user_id: user?.id ?? null,
        once_key,
      }).select('*').single()
      if (!error) saved = data as OrderRow
      else if (error.code === '23505' && error.message.includes('website_orders_once_idx')) {
        const first = await findSame()
        if (first) return alreadyOrdered(first, user?.id)
        break
      } else if (withCharge && ['PGRST204', '42703'].includes(error.code)) {
        withCharge = false // The database does not know charges yet. The order matters more; the emails still say it.
      } else if (error.code !== '23505') {
        console.error('Order insert failed', error.code, error.message)
        break
      }
    }
  } catch (error) {
    console.error('Order insert failed', error)
  }

  // Staff alerts only run when the WhatsApp Cloud API is set up (token + payment method in Meta).
  const orderId = saved?.id
  if (orderId && isWhatsAppConfigured()) after(() => dispatchOrderAlerts(orderId).catch((error) => console.error('Order alert failed', error)))

  const order = { order_number: saved?.order_number ?? null, items, subtotal, delivery_charge: deliveryCharge, customer_name: name, customer_phone: phone, location, landmark, note, created_at: saved?.created_at }
  let received = true
  // A saved order is in Orders. The team gets an email at once when it does not go to WhatsApp. If that fails, mailWaitingOrders tries again.
  if (!saved) received = await mailNewOrder(order)
  else after(() => mailOrderNow(saved.id).catch((error) => console.error('Order email failed', error instanceof Error ? error.message : 'unknown error')))
  // Never told "we have your order" when nothing reached the team.
  const email = user?.email
  if (received && email) after(() => mailCustomer(email, order))
  return Response.json({ orderNumber: order.order_number, subtotal, deliveryCharge, received, whatsappLink: customerWhatsAppLink(order) }, { status: 201 })
}
