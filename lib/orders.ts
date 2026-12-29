import { createAdminClient } from '@/lib/supabase/server'
import { getStaff, isWhatsAppConfigured, sendOrderAlert, sendTakenNotice, sendText, staffName, type SendResult } from '@/lib/whatsapp'
import { sendMail, sendShopMail } from '@/lib/mail'
import { noteOrderMail } from '@/lib/notices'
import { siteConfig } from '@/lib/site-config'

export const ORDER_STATUSES = ['received', 'accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const STATUS_LABELS: Record<OrderStatus, string> = {
  received: 'Received',
  accepted: 'Accepted',
  packed: 'Packed',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
}

export type OrderItem = { id: string; slug: string; name: string; size: string; price: number; quantity: number }

export type OrderRow = {
  id: string
  order_number: string
  customer_name: string
  customer_phone: string
  location: string
  landmark: string
  note: string
  payment_method: string
  items: OrderItem[]
  subtotal: number
  delivery_charge?: number | null
  status: OrderStatus
  status_history: { status: string; at: string; by?: string }[]
  alert_status: string
  alert_results: SendResult[]
  alert_attempts: number
  claimed_by_phone: string | null
  claimed_by_name: string | null
  claimed_at: string | null
  is_test: boolean
  created_at: string
  deleted_at?: string | null
}

export function formatRs(value: number) {
  return `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value)}`
}

export function newOrderNumber() {
  const now = new Date(Date.now() + 345 * 60_000) // Nepal time (UTC+5:45)
  const date = now.toISOString().slice(2, 10).replace(/-/g, '')
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `MG-${date}-${suffix}`
}

export function itemsSummary(items: OrderItem[]) {
  return items.map((item) => `${item.name} x${item.quantity}`).join(', ')
}

/** The total with the delivery, when the charge was known while ordering. */
export const orderTotal = (order: Pick<OrderRow, 'subtotal' | 'delivery_charge'>) => Number(order.subtotal) + Number(order.delivery_charge ?? 0)
const hasCharge = (order: Pick<OrderRow, 'delivery_charge'>) => order.delivery_charge !== null && order.delivery_charge !== undefined
const totalLines = (order: Pick<OrderRow, 'subtotal' | 'delivery_charge'>) => (hasCharge(order)
  ? [`Delivery: ${Number(order.delivery_charge) ? formatRs(Number(order.delivery_charge)) : 'free'}`, `Total: ${formatRs(orderTotal(order))}`]
  : [`Total: ${formatRs(order.subtotal)} + delivery`])

type WhatsAppOrder = Pick<OrderRow, 'items' | 'subtotal' | 'delivery_charge' | 'customer_name' | 'customer_phone' | 'location' | 'landmark' | 'note'> & { order_number: string | null }

/** Opens a chat with the shop, with the whole order already typed. The customer only has to press Send. */
export function customerWhatsAppLink(order: WhatsAppOrder) {
  const lines = [
    `Namaste MedGlow Pharmacy, I would like to place ${order.order_number ? `order ${order.order_number}` : 'an order'} from the website.`,
    '',
    ...order.items.map((item) => `• ${item.name} × ${item.quantity} — ${formatRs(item.price * item.quantity)}`),
    ...totalLines(order),
    '',
    `Name: ${order.customer_name}`,
    `Phone: +${order.customer_phone}`,
    `Location: ${order.location}`,
    ...(order.landmark ? [`Landmark: ${order.landmark}`] : []),
    ...(order.note ? [`Note: ${order.note}`] : []),
    '',
    hasCharge(order) ? 'Please confirm stock and payment.' : 'Please confirm stock, delivery charge and payment.',
  ]
  return `https://wa.me/${(process.env.SHOP_WHATSAPP_NUMBER || siteConfig.phone).replace(/\D/g, '')}?text=${encodeURIComponent(lines.join('\n'))}`
}

/** Tells the shop about every order by email, so it does not depend on WhatsApp. Returns false when the email did not go out. */
export async function mailNewOrder(order: WhatsAppOrder) {
  const sent = await sendShopMail({
    subject: `New order ${order.order_number || 'without a number'}: ${formatRs(orderTotal(order))}, ${order.customer_name}`,
    text: [
      `${order.customer_name} placed an order on the website.`, '',
      ...(order.order_number ? [`Order: ${order.order_number}`] : ['The database did not answer, so this order is NOT in Orders. Please keep this email.']),
      ...order.items.map((item) => `${item.quantity} x ${item.name}: ${formatRs(item.price * item.quantity)}`),
      ...totalLines(order), '',
      `Phone: +${order.customer_phone}`, `Address: ${order.location}`,
      ...(order.landmark ? [`Landmark: ${order.landmark}`] : []), ...(order.note ? [`Note: ${order.note}`] : []), '',
      `Please call the customer to confirm the stock${hasCharge(order) ? '' : ', the delivery charge'} and the payment. They may not have WhatsApp.`, '',
      `${siteConfig.url}/admin/orders`,
    ].join('\n'),
  }).catch(() => false)
  await noteOrderMail(sent)
  return sent
}

/** The customer gets the order by email too, at the address they signed in with. */
export function mailCustomer(email: string, order: WhatsAppOrder) {
  return sendMail({
    to: [email], subject: `We have your order${order.order_number ? ` ${order.order_number}` : ''} - MedGlow Pharmacy`,
    text: [
      `Namaste ${order.customer_name},`, '', 'Thank you. We have your order.', '',
      ...(order.order_number ? [`Order: ${order.order_number}`] : []),
      ...order.items.map((item) => `${item.quantity} x ${item.name}: ${formatRs(item.price * item.quantity)}`),
      ...totalLines(order), `Deliver to: ${order.location}`, '',
      `Our team calls you on +${order.customer_phone} to confirm the stock${hasCharge(order) ? '' : ', the delivery charge'} and how to pay. You pay nothing before that.`, '',
      ...(order.order_number ? ['See the order, or cancel it until our team accepts it:', `${siteConfig.url}/account`, ''] : []),
      `If something arrives damaged, we change it. Send us a photo on WhatsApp or call ${siteConfig.phoneLabel}.`, '',
      'You did not order this? Please reply to this email.', '', 'MedGlow Pharmacy', siteConfig.address,
    ].join('\n'),
  }).catch(() => false)
}

/** Sends the "Accept order" template to every staff number and records the result on the order. */
export async function dispatchOrderAlerts(orderId: string) {
  const db = createAdminClient()
  const { data } = await db.from('website_orders').select('*').eq('id', orderId).single()
  const order = data as OrderRow | null
  if (!order || order.claimed_by_phone || order.deleted_at) return
  const staff = getStaff()
  if (!isWhatsAppConfigured() || staff.length === 0) {
    await db.from('website_orders').update({ alert_status: 'not_configured', alert_attempts: order.alert_attempts + 1, updated_at: new Date().toISOString() }).eq('id', orderId)
    return
  }
  const alert = {
    orderNumber: order.order_number,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    location: [order.location, order.landmark].filter(Boolean).join(', '),
    itemsText: itemsSummary(order.items),
    total: new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(orderTotal(order)),
  }
  const results: SendResult[] = []
  for (const person of staff) {
    let result = await sendOrderAlert(person.phone, alert)
    if (!result.ok && !result.code) result = await sendOrderAlert(person.phone, alert) // one retry on network errors
    results.push(result)
  }
  const sent = results.filter((result) => result.ok).length
  await db.from('website_orders').update({
    alert_status: sent === results.length ? 'sent' : sent > 0 ? 'partial' : 'failed',
    alert_results: results,
    alert_attempts: order.alert_attempts + 1,
    updated_at: new Date().toISOString(),
  }).eq('id', orderId)
}

/** First staff member to tap "Accept order" wins. Atomic: only one update can succeed. */
export async function claimOrder(orderNumber: string, phone: string) {
  const db = createAdminClient()
  const digits = phone.replace(/\D/g, '')
  const isStaff = getStaff().some((staff) => staff.phone === digits)
  if (!isStaff) return
  const name = staffName(digits)
  const now = new Date().toISOString()
  const { data: current } = await db.from('website_orders').select('*').eq('order_number', orderNumber).maybeSingle()
  if (!current || current.deleted_at) {
    await sendText(digits, `Order ${orderNumber} was not found. It may have been deleted.`)
    return
  }
  const history = [...((current.status_history as OrderRow['status_history']) || []), { status: 'accepted', at: now, by: name }]
  const { data: won } = await db
    .from('website_orders')
    .update({ claimed_by_phone: digits, claimed_by_name: name, claimed_at: now, status: 'accepted', status_history: history, updated_at: now })
    .eq('order_number', orderNumber)
    .is('claimed_by_phone', null)
    .neq('status', 'cancelled')
    .select('*')
    .maybeSingle()

  if (!won) {
    const { data: existing } = await db.from('website_orders').select('claimed_by_name,claimed_by_phone,status').eq('order_number', orderNumber).maybeSingle()
    const by = existing?.claimed_by_phone === digits ? 'you' : existing?.claimed_by_name || 'someone else'
    await sendText(digits, existing?.status === 'cancelled' ? `Order ${orderNumber} was cancelled.` : `Order ${orderNumber} was already accepted by ${by}.`)
    return
  }

  const order = won as OrderRow
  const details = [
    `✅ You accepted order ${order.order_number}`,
    `Customer: ${order.customer_name}`,
    `Phone: +${order.customer_phone}`,
    `Location: ${order.location}${order.landmark ? ` (${order.landmark})` : ''}`,
    `Payment: ${order.payment_method.toUpperCase()}`,
    '',
    ...order.items.map((item) => `• ${item.name}${item.size ? ` (${item.size})` : ''} × ${item.quantity} = ${formatRs(item.price * item.quantity)}`),
    '',
    ...totalLines(order),
    order.note ? `Note: ${order.note}` : '',
    `Chat with customer: https://wa.me/${order.customer_phone}`,
  ].filter((line, index, all) => line !== '' || (all[index - 1] ?? '') !== '')
  await sendText(digits, details.join('\n'))
  await Promise.all(getStaff().filter((staff) => staff.phone !== digits).map((staff) => sendTakenNotice(staff.phone, order.order_number, name)))
}
