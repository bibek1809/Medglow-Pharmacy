import { createAdminClient } from '@/lib/supabase/server'
import { getStaff, isWhatsAppConfigured, sendOrderAlert, sendTakenNotice, sendText, staffName, type SendResult } from '@/lib/whatsapp'
import { sendMail, sendShopMail, toTeam } from '@/lib/mail'
import { mailButton, mailFacts, mailHeading, mailNote, mailPage, mailProducts, mailSteps, mailText } from '@/lib/mail-design'
import { noteOrderMail } from '@/lib/notices'
import { splitLocation } from '@/lib/delivery-places'
import { CHANNEL_NAMES } from '@/lib/chat-types'
import { orderChannel, orderChat, type OrderChat } from '@/lib/order-channel'
import { siteConfig } from '@/lib/site-config'

export const ORDER_STATUSES = ['received', 'accepted', 'medipro', 'courier', 'packed', 'out_for_delivery', 'delivered', 'cancelled'] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

/** What the customer reads. The steps inside the shop are "Being prepared" for them. */
export const STATUS_LABELS: Record<OrderStatus, string> = {
  received: 'Received',
  accepted: 'Accepted',
  medipro: 'Being prepared',
  courier: 'Being prepared',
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
  status_history: { status: string; at: string; by?: string; name?: string; chat?: OrderChat }[]
  courier_id?: string | null
  courier_status?: string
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

type WhatsAppOrder = Pick<OrderRow, 'items' | 'subtotal' | 'delivery_charge' | 'customer_name' | 'customer_phone' | 'location' | 'landmark' | 'note'> & { order_number: string | null; created_at?: string }

// ---- the parts that the order emails share
const orderDate = (order: WhatsAppOrder) => new Date(order.created_at || Date.now()).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true })
const productTable = (order: WhatsAppOrder, unknown = 'We tell you by phone') => mailProducts(
  order.items.map((item) => ({ name: item.name, quantity: item.quantity, price: formatRs(item.price), amount: formatRs(item.price * item.quantity) })),
  [
    { name: 'Products', value: formatRs(Number(order.subtotal)) },
    { name: 'Delivery', value: !hasCharge(order) ? unknown : Number(order.delivery_charge) ? formatRs(Number(order.delivery_charge)) : 'Free' },
    { name: hasCharge(order) ? 'Total' : 'Total without delivery', value: formatRs(orderTotal(order)) },
  ],
)
const placeLines = (location: string) => { const { address, place } = splitLocation(location); return [...(place ? [`Delivery place: ${place}`] : []), `Address: ${address}`] }
const personRows = (order: WhatsAppOrder) => [
  { name: 'Name', value: order.customer_name }, { name: 'Phone', value: `+${order.customer_phone}`, href: `tel:+${order.customer_phone}` },
  { name: 'Delivery place', value: splitLocation(order.location).place }, { name: 'Address', value: splitLocation(order.location).address }, { name: 'Landmark', value: order.landmark }, { name: 'Note', value: order.note },
]
const orderRows = (order: WhatsAppOrder) => [{ name: 'Order number', value: order.order_number || '' }, { name: 'Ordered on', value: orderDate(order) }]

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
    ...placeLines(order.location),
    ...(order.landmark ? [`Landmark: ${order.landmark}`] : []),
    ...(order.note ? [`Note: ${order.note}`] : []),
    '',
    hasCharge(order) ? 'Please confirm stock and payment.' : 'Please confirm stock, delivery charge and payment.',
  ]
  return `https://wa.me/${(process.env.SHOP_WHATSAPP_NUMBER || siteConfig.phone).replace(/\D/g, '')}?text=${encodeURIComponent(lines.join('\n'))}`
}

/**
 * Emails about orders go to all active employees, because they answer the customers: to the head, the others in CC. The admin email gets none.
 * Only when there is no employee, or the database does not answer, the shop's own email gets it: an order is never lost.
 */
export async function mailOrderTeam(mail: { subject: string; text: string; html?: string }) {
  let team: { email: string; level: string }[] = []
  try {
    const { data } = await createAdminClient().from('employees').select('email,level').eq('is_active', true).order('email').limit(100)
    team = (data || []).filter((person) => person.email)
  } catch { /* the shop's email gets it */ }
  return team.length ? sendMail({ ...toTeam(team), ...mail }) : sendShopMail(mail)
}

/** An order that the team made from a chat: nobody "opened it in WhatsApp". */
const chatOf = (order: WhatsAppOrder) => { const chat = orderChat((order as Partial<OrderRow>).status_history); return chat && CHANNEL_NAMES[chat.channel] }

function newOrderHtml(order: WhatsAppOrder, waited: boolean) {
  const chat = chatOf(order)
  const steps = [
    ...(order.order_number && !waited ? ['Accept the order in Orders first, so that nobody calls twice.'] : []),
    chat ? 'Look at the chat in Social media. The customer has to confirm the order there.' : waited ? 'Look in WhatsApp. If the message is there, answer it. If not, call the customer.' : 'Call the customer. They may not have WhatsApp.',
    `Confirm the stock${hasCharge(order) ? '' : ', the delivery charge'} and the payment.`,
    ...(order.order_number && waited ? ['Accept the order in Orders.'] : []),
  ]
  return mailPage({
    team: true, title: chat ? `Order from a ${chat} chat not accepted yet` : waited ? 'WhatsApp order not accepted yet' : 'New order from the website', preview: `${order.customer_name}, ${formatRs(orderTotal(order))}, +${order.customer_phone}`,
    body: mailNote(!order.order_number ? 'The database did not answer, so this order is NOT in Orders. Please keep this email.' : chat ? `The team made this order from a ${chat} chat, but nobody has accepted it for one hour.` : waited ? 'The customer opened this order in WhatsApp, but nobody has accepted it for one hour.' : 'This order did NOT come through WhatsApp. Please call the customer.')
      + mailFacts([...orderRows(order), ...personRows(order)]) + mailHeading('Products') + productTable(order, 'Not fixed yet')
      + mailHeading('What to do') + mailSteps(steps) + (order.order_number ? mailButton('Open Orders', `${siteConfig.url}/admin/orders`) : ''),
  })
}

/** The customer cancelled an order that the team already knew about. */
export function mailCancelled(order: WhatsAppOrder) {
  return mailOrderTeam({
    subject: `Order ${order.order_number} was cancelled by the customer`,
    text: `${order.customer_name} (+${order.customer_phone}) cancelled order ${order.order_number}, ${formatRs(Number(order.subtotal))}. Please do not send it.`,
    html: mailPage({
      team: true, title: 'Order cancelled by the customer', preview: `${order.order_number}, ${order.customer_name}`,
      body: mailNote('Please do not send this order.') + mailFacts([...orderRows(order), ...personRows(order)]) + mailHeading('Products') + productTable(order, 'Not fixed yet'),
    }),
  })
}

/** Tells the team about an order by email. `waited`: the customer opened it in WhatsApp, but nobody accepted it. Returns false when the email did not go out. */
export async function mailNewOrder(order: WhatsAppOrder, waited = false) {
  const chat = chatOf(order)
  const sent = await mailOrderTeam({
    html: newOrderHtml(order, waited),
    subject: `${chat ? `Order from a ${chat} chat not accepted yet` : waited ? 'WhatsApp order not accepted yet' : 'New order'} ${order.order_number || 'without a number'}: ${formatRs(orderTotal(order))}, ${order.customer_name}`,
    text: [
      chat ? `The team made this order from a ${chat} chat with ${order.customer_name}, but nobody has accepted it in Orders yet.` : waited ? `${order.customer_name} opened this order in WhatsApp, but nobody has accepted it in Orders yet.` : `${order.customer_name} placed an order on the website${order.order_number ? ' and did not open it in WhatsApp' : ''}.`, '',
      ...(order.order_number ? [`Order: ${order.order_number}`] : ['The database did not answer, so this order is NOT in Orders. Please keep this email.']),
      ...order.items.map((item) => `${item.quantity} x ${item.name}: ${formatRs(item.price * item.quantity)}`),
      ...totalLines(order), '',
      `Phone: +${order.customer_phone}`, ...placeLines(order.location),
      ...(order.landmark ? [`Landmark: ${order.landmark}`] : []), ...(order.note ? [`Note: ${order.note}`] : []), '',
      `Confirm the stock${hasCharge(order) ? '' : ', the delivery charge'} and the payment with the customer.`,
      chat ? 'Please look at the chat in Social media and accept the order in Orders.' : waited ? 'Did the message come in WhatsApp? Then answer there and accept the order in Orders. If no message came, please call the customer.' : 'Please call the customer. They may not have WhatsApp.', ...(order.order_number ? ['Before you call, accept the order on the shop computer, so that nobody calls twice.'] : []), '',
      `${siteConfig.url}/admin/orders`,
    ].join('\n'),
  }).catch(() => false)
  await noteOrderMail(sent)
  return sent
}

type MailedOrder = OrderRow & { updated_at: string }

/** Sends one email about this order, never two. Returns false only when the email did not go out. */
async function mailOnce(order: MailedOrder, waited: boolean, now = Date.now()) {
  const db = createAdminClient()
  // Noted before sending, and only if nobody changed the order: so two runs at once never send two emails.
  const at = new Date(now).toISOString()
  const { data: mine } = await db.from('website_orders').update({ status_history: [...(order.status_history || []), { status: 'mailed', at, by: 'website' }], updated_at: at }).eq('id', order.id).eq('updated_at', order.updated_at).select('id')
  if (!mine?.length || await mailNewOrder(order, waited)) return true
  // The email failed: take the note away again, so that the next run tries once more.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data: fresh } = await db.from('website_orders').select('status_history,updated_at').eq('id', order.id).maybeSingle()
    if (!fresh) break
    const { data: undone } = await db.from('website_orders').update({ status_history: (fresh.status_history as OrderRow['status_history']).filter((entry) => entry.status !== 'mailed'), updated_at: new Date().toISOString() }).eq('id', order.id).eq('updated_at', fresh.updated_at).select('id')
    if (undone?.length) break
  }
  return false
}

/** An order that does not go to WhatsApp: the team gets the email at once. If it fails, mailWaitingOrders tries again. */
export async function mailOrderNow(id: string) {
  const { data } = await createAdminClient().from('website_orders').select('*').eq('id', id).maybeSingle()
  const order = data as MailedOrder | null
  if (!order || order.status !== 'received' || order.deleted_at || order.is_test) return
  if (orderChannel(order.status_history) === 'whatsapp' || (order.status_history || []).some((entry) => entry.status === 'mailed')) return
  await mailOnce(order, false)
}

const MAIL_AFTER_MS = 5 * 60_000 // the email goes out at once (mailOrderNow); this is the second try when that failed
const WHATSAPP_MAIL_AFTER_MS = 60 * 60_000 // they may have opened WhatsApp without pressing Send
const MAIL_UNTIL_MS = 2 * 86_400_000

/**
 * The shop gets no email about an order that the team answers on WhatsApp.
 * An order that somebody accepted, cancelled or deleted meanwhile needs no email. The history remembers that the email went out.
 */
export async function mailWaitingOrders(now = Date.now()) {
  const db = createAdminClient()
  const { data, error } = await db.from('website_orders').select('*').eq('status', 'received').gte('created_at', new Date(now - MAIL_UNTIL_MS).toISOString()).order('created_at', { ascending: true }).limit(200)
  if (error) throw new Error(error.code || 'database')
  for (const order of (data || []) as MailedOrder[]) {
    const history = order.status_history || [], onWhatsApp = orderChannel(history) === 'whatsapp'
    if (order.deleted_at || order.is_test || history.some((entry) => entry.status === 'mailed')) continue
    if (now - Date.parse(order.created_at) < (onWhatsApp ? WHATSAPP_MAIL_AFTER_MS : MAIL_AFTER_MS)) continue
    if (await mailOnce(order, onWhatsApp, now)) continue
    break // Gmail does not answer, so the others wait for the next run too.
  }
}

/** The customer gets the order by email too, at the address they signed in with. */
export function mailCustomer(email: string, order: WhatsAppOrder) {
  return sendMail({
    html: mailPage({
      title: 'We have your order', preview: `${order.order_number ? `Order ${order.order_number}, ` : ''}${formatRs(orderTotal(order))}. Our team confirms it with you.`,
      body: mailText(`Namaste ${order.customer_name},`) + mailText('Thank you for ordering from MedGlow Pharmacy. This is your order:')
        + mailFacts(orderRows(order)) + mailHeading('Your products') + productTable(order)
        + mailHeading('Delivery details') + mailFacts(personRows(order).map(({ name, value }) => ({ name, value })))
        + mailHeading('What happens next') + mailSteps([
          `Our team calls you on +${order.customer_phone}, or answers you on WhatsApp if you sent the order there.`,
          `We confirm the stock${hasCharge(order) ? '' : ', the delivery charge'} and how to pay. You pay nothing before that.`,
          'Then we pack your order and send it to you.',
        ])
        + (order.order_number ? mailButton('See or cancel my order', `${siteConfig.url}/account`) + `<p style="margin:6px 0 0;font-size:13px;color:#5b6773">You can cancel until our team accepts the order.</p>` : '')
        + mailHeading('Good to know') + mailText('If something arrives damaged, we change it. Send us a photo on WhatsApp or call us.') + mailText('You did not order this? Please reply to this email.'),
    }),
    to: [email], subject: `We have your order${order.order_number ? ` ${order.order_number}` : ''} - MedGlow Pharmacy`,
    text: [
      `Namaste ${order.customer_name},`, '', 'Thank you. We have your order.', '',
      ...(order.order_number ? [`Order: ${order.order_number}`] : []),
      ...order.items.map((item) => `${item.quantity} x ${item.name}: ${formatRs(item.price * item.quantity)}`),
      ...totalLines(order), `Deliver to: ${order.location}`, '',
      `Our team calls you on +${order.customer_phone}, or answers you on WhatsApp if you sent the order there too, to confirm the stock${hasCharge(order) ? '' : ', the delivery charge'} and how to pay. You pay nothing before that.`, '',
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
  const history = [...((current.status_history as OrderRow['status_history']) || []), { status: 'accepted', at: now, by: name, name }]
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
