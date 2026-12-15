import { after } from 'next/server'
import { getProducts } from '@/lib/products'
import { isGoogleLoginOn } from '@/lib/account'
import { createAdminClient, createClient } from '@/lib/supabase/server'
import { customerWhatsAppLink, dispatchOrderAlerts, newOrderNumber, type OrderItem, type OrderRow } from '@/lib/orders'
import { normalizePhone, text } from '@/lib/form-input'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { isWhatsAppConfigured } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Please place the order from the MedGlow website.' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid order.' }, { status: 400 })

  // Honeypot field: real customers never fill it.
  if (text(body.website, 100)) return Response.json({ error: 'Invalid order.' }, { status: 400 })

  const name = text(body.name, 80)
  const phone = normalizePhone(body.phone)
  const location = text(body.location, 300)
  const landmark = text(body.landmark, 200)
  const note = text(body.note, 500)
  if (name.length < 2) return Response.json({ error: 'Please enter your name.' }, { status: 400 })
  if (!phone) return Response.json({ error: 'Please enter a valid Nepali mobile number (98XXXXXXXX or 97XXXXXXXX).' }, { status: 400 })
  if (location.length < 3) return Response.json({ error: 'Please enter your delivery location (area, tole, ward).' }, { status: 400 })

  const requested = Array.isArray(body.items) ? body.items.slice(0, 50) : []
  if (!requested.length) return Response.json({ error: 'Your cart is empty.' }, { status: 400 })

  // Prices always come from the catalogue on the server, never from the browser.
  const catalogue = await getProducts()
  const byId = new Map(catalogue.map((product) => [product.id, product]))
  // Product ids change when the list is loaded into the database, so an older cart is matched by slug.
  const bySlug = new Map(catalogue.map((product) => [product.slug, product]))
  const items: OrderItem[] = []
  for (const entry of requested) {
    const product = byId.get(String(entry?.id ?? '')) || bySlug.get(String(entry?.slug ?? ''))
    const quantity = Math.floor(Number(entry?.quantity))
    if (!product || !product.inStock || product.price === null || !Number.isFinite(quantity) || quantity < 1 || quantity > 20) continue
    items.push({ id: product.id, slug: product.slug, name: product.name, size: product.size, price: product.price, quantity })
  }
  if (!items.length) return Response.json({ error: 'The items in your cart are no longer available. Please refresh the shop.' }, { status: 409 })
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0)

  // WhatsApp is how the team receives orders, so a database problem must never lose one:
  // the customer is still handed over to WhatsApp, just without an order number.
  let userId: string | null = null
  if (isGoogleLoginOn()) {
    try { userId = (await (await createClient()).auth.getUser()).data.user?.id ?? null } catch { /* order as a guest */ }
  }
  let saved: OrderRow | null = null
  try {
    const db = createAdminClient()
    const now = new Date().toISOString()
    for (let attempt = 0; attempt < 3 && !saved; attempt += 1) {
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
        status_history: [{ status: 'received', at: now }],
        ...(userId ? { user_id: userId } : {}),
      }).select('*').single()
      if (!error) saved = data as OrderRow
      else if (userId && /user_id/.test(error.message)) userId = null // the accounts SQL file was not run yet
      else if (error.code !== '23505') {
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

  const whatsappLink = customerWhatsAppLink({ order_number: saved?.order_number ?? null, items, subtotal, customer_name: name, customer_phone: phone, location, landmark, note })
  return Response.json({ orderNumber: saved?.order_number ?? null, subtotal, whatsappLink }, { status: 201 })
}
