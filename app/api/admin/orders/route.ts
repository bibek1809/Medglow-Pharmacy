import { createHash } from 'node:crypto'
import { after } from 'next/server'
import { getAdminUser, getColleagues, getTeamMember, isSuperAdmin, workerName } from '@/lib/admin-auth'
import { normalizePhone, text } from '@/lib/form-input'
import { alertAgain, isOpenStatus, mailWaitingOrders, newOrderNumber, orderTaken, type OrderItem, type OrderRow } from '@/lib/orders'
import { ORDER_SOURCES, orderChannel, type OrderSource } from '@/lib/order-channel'
import { canOrder } from '@/lib/product-types'
import { getProducts } from '@/lib/products'
import { branchOf, courierReady, followParcels, sendParcel } from '@/lib/courier'
import { splitLocation } from '@/lib/delivery-places'
import { moneyOf, ORDER_STEPS, ORDER_TICKS, PAY_METHODS, STEP_NAMES, stepOf, tickOf, type OrderTick, type Payment, type PayMethod } from '@/lib/order-steps'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'
import { readTeam } from '@/lib/team-alerts'

export const dynamic = 'force-dynamic'

const DELIVERED_STAYS_MS = 2 * 86_400_000 // then a delivered order moves to Deleted by itself
const UNPAID_STAYS_MS = 30 * 86_400_000 // with money still to come it stays longer, for example until Nepal Can Move pays
const DELETED_STAYS_MS = 7 * 86_400_000 // then an order in Deleted is erased and cannot come back
const SETUP_NEEDED = 'Deleting orders is not set up yet. Please run the script 20261226000000_deleted_orders.sql in Supabase first.'
const PAYMENT_SETUP = 'Payments are not set up yet. Please run the script 20270102000000_order_payments.sql in Supabase first.'
/** The database does not know the column yet: the script was not run. */
const isMissingColumn = (error: { code?: string } | null) => error?.code === '42703' || error?.code === 'PGRST204'
const SALES_SETUP = 'The sales record is not set up yet. Please run the script 20261229100000_sales_record.sql in Supabase first.'
const isOrderId = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)

export async function GET(request: Request) {
  const member = await getTeamMember()
  if (!member) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const query = new URL(request.url).searchParams, status = query.get('status')
  // Only letters, digits and a few signs: the words become a part of the question to the database.
  const search = (query.get('q') || '').normalize('NFC').replace(/[^\p{L}\p{M}\p{N} +-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
  const db = createAdminClient()
  // On the shop computer everybody uses one login, so the team chooses a name there.
  const team = async () => ({ staff: member.admin ? (await readTeam().catch(() => [])).filter((person) => person.phone).map((person) => ({ phone: person.phone, name: person.full_name })) : [], courier: courierReady(), ...(member.admin && status !== 'deleted' ? { people: await getColleagues(), needsName: !isSuperAdmin(member.user) } : {}) })
  if (status === 'sales') {
    // Every delivered order, also the erased ones, without anything about the customer.
    if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
    const sales: unknown[] = []
    for (let start = 0; start < 50_000; start += 1000) {
      const { data, error } = await db.from('sales_records').select('*').order('delivered_at', { ascending: false }).order('order_number').range(start, start + 999)
      if (error) return Response.json({ error: ['42P01', 'PGRST205'].includes(error.code) ? SALES_SETUP : 'The sales record could not be loaded. Please try again.' }, { status: 503 })
      sales.push(...(data || []))
      if ((data || []).length < 1000) break
    }
    return Response.json({ sales })
  }
  const now = Date.now()
  const { error: eraseError } = await db.from('website_orders').delete().lt('deleted_at', new Date(now - DELETED_STAYS_MS).toISOString())
  if (eraseError && !isMissingColumn(eraseError)) console.error('Old deleted orders could not be erased', eraseError.code)

  const list = () => db.from('website_orders').select('*').limit(300)
  /** The page rings for these, also while another list is on screen. Without an answer it keeps the ones it knows. */
  const waiting = async () => {
    const { data } = await db.from('website_orders').select('order_number').eq('status', 'received').eq('is_test', false).is('deleted_at', null).limit(300)
    return data?.map((order) => order.order_number as string)
  }
  if (search.length > 1) {
    // In every list, also in Deleted: by order number, name, phone or the number of Nepal Can Move. A phone is found with and without 977 and spaces.
    const digits = search.replace(/\D/g, ''), phone = digits.length > 10 && digits.startsWith('977') ? digits.slice(3) : digits
    const { data, error } = await db.from('website_orders').select('*')
      .or([`order_number.ilike.*${search}*`, `customer_name.ilike.*${search}*`, ...(phone.length > 3 && !/\p{L}/u.test(search) ? [`customer_phone.ilike.*${phone}*`, `courier_id.ilike.*${digits}*`] : [])].join(','))
      .order('created_at', { ascending: false }).limit(60)
    if (error) return Response.json({ error: 'The search did not work. Please try again.' }, { status: 503 })
    return Response.json({ orders: data, waiting: await waiting(), ...(await team()) })
  }
  if (status === 'deleted') {
    const { data, error } = await list().not('deleted_at', 'is', null).order('deleted_at', { ascending: false })
    if (error) return Response.json({ error: isMissingColumn(error) ? SETUP_NEEDED : 'Unable to load the deleted orders. Please try again.' }, { status: 503 })
    return Response.json({ orders: data, waiting: await waiting(), ...(await team()) })
  }

  const finished = (stays: number) => db.from('website_orders')
    .update({ deleted_at: new Date(now).toISOString(), deleted_by: 'automatic' })
    .eq('status', 'delivered').is('deleted_at', null).lt('updated_at', new Date(now - stays).toISOString())
  for (const { error } of await Promise.all([finished(DELIVERED_STAYS_MS).eq('payment_state', 'paid'), finished(UNPAID_STAYS_MS)])) if (error && !isMissingColumn(error)) console.error('Delivered orders could not be moved', error.code)

  const newest = () => {
    const query = list().order('created_at', { ascending: false })
    if (status === 'accepted') return query.in('status', ['accepted', ...ORDER_TICKS])
    return status && [...ORDER_STEPS, 'cancelled'].includes(status as never) ? query.eq('status', status) : query
  }
  let { data, error } = await newest().is('deleted_at', null)
  if (isMissingColumn(error)) ({ data, error } = await newest())
  if (error) return Response.json({ error: 'Unable to load orders. Has the orders migration been run in Supabase?' }, { status: 503 })
  // Also without the event in Supabase, the email goes out when somebody of the team opens the website.
  after(() => Promise.all([mailWaitingOrders().catch(() => console.error('Waiting orders could not be checked')), followParcels().catch(() => console.error('Nepal Can Move could not be asked'))]))
  return Response.json({ orders: data, waiting: await waiting(), ...(await team()) })
}

const notSaved = () => Response.json({ error: 'The change was not saved. Please try again.' }, { status: 503 })
const changedMeanwhile = (order?: OrderRow) => Response.json({ error: order?.status === 'cancelled' && order.status_history?.findLast((entry) => entry.status === 'cancelled')?.by === 'customer' ? `The customer cancelled order ${order.order_number}. Please do not send it.` : 'This order was changed a moment ago. Please look at it again.' }, { status: 409 })

/**
 * Somebody of the team adds an order that came by social media, as a normal WhatsApp message, by phone or in the shop, so that every order is in one list. It is accepted at once.
 */
export async function POST(request: Request) {
  const member = await getTeamMember()
  if (!member) return Response.json({ error: 'Team access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  const wrong = (error: string, status = 400) => Response.json({ error }, { status })
  const name = text(body?.name, 80), phone = normalizePhone(body?.phone), location = text(body?.location, 300)
  if (name.length < 2) return wrong('Enter the name of the customer.')
  if (!phone) return wrong('Enter a valid mobile number, for example 98XXXXXXXX.')
  if (location.length < 3) return wrong('Enter where to deliver.')
  const charge = body.charge ?? null, source = String(body.source || '') as OrderSource
  if (!Object.hasOwn(ORDER_SOURCES, source) || source === 'website') return wrong('Choose where the order came from.')
  if (charge !== null && (!Number.isInteger(charge) || charge < 0 || charge > 100_000)) return wrong('Enter the delivery charge as a whole number, or leave it empty.')

  const catalogue = new Map((await getProducts()).map((product) => [product.slug, product]))
  const items: OrderItem[] = []
  for (const entry of Array.isArray(body.items) ? body.items.slice(0, 50) : []) {
    const product = catalogue.get(String(entry?.slug ?? '')), quantity = Number(entry?.quantity)
    if (!product || !canOrder(product) || product.price === null) return wrong(`${product?.name || 'One product'} is sold out or not on the website any more.`, 409)
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) return wrong('Choose an amount from 1 to 20 for each product.')
    if (!items.some((item) => item.id === product.id)) items.push({ id: product.id, slug: product.slug, name: product.name, size: product.size, price: product.price, quantity })
  }
  if (!items.length) return wrong('Choose at least one product.')
  const db = createAdminClient(), now = new Date(), same = (list: OrderItem[]) => list.map((item) => `${item.slug} x${item.quantity}`).sort().join('|')
  const { data: open, error: readError } = await db.from('website_orders').select('*').eq('customer_phone', phone).gte('created_at', new Date(now.getTime() - 2 * 86_400_000).toISOString()).limit(50)
  if (readError) return notSaved()
  const there = ((open || []) as OrderRow[]).find((order) => !order.deleted_at && order.status !== 'cancelled' && same(order.items) === same(items))
  if (there) return wrong(`This order is already in Orders: ${there.order_number}.`, 409)
  const subtotal = items.reduce((total, item) => total + item.price * item.quantity, 0), at = now.toISOString(), by = member.user.email || 'admin', worker = await workerName(member, body.who)
  if (!worker) return wrong('Choose your name at the top first, so that everybody sees who added this order.')
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, error } = await db.from('website_orders').insert({
      order_number: newOrderNumber(), customer_name: name, customer_phone: phone, location, landmark: '', note: text(body.note, 500), payment_method: 'whatsapp', items, subtotal, delivery_charge: charge, source, status: 'accepted', claimed_by_name: worker, claimed_at: at,
      status_history: [{ status: 'received', at, by, name: worker }, { status: source === 'whatsapp' ? 'whatsapp' : 'website', at, by }, { status: 'accepted', at, by, name: worker }],
      once_key: createHash('sha256').update(`team|${phone}|${new Date(now.getTime() + 345 * 60_000).toISOString().slice(0, 10)}|${same(items)}`).digest('hex'),
    }).select('order_number').single()
    if (!error) return Response.json({ number: data.order_number, total: subtotal }, { status: 201 })
    if (error.code === '23505' && error.message.includes('website_orders_once_idx')) return wrong('This order was added a moment ago. Refresh the list.', 409)
    if (isMissingColumn(error)) return wrong(PAYMENT_SETUP, 503)
    if (error.code !== '23505') { console.error('Order could not be added', error.code); break }
  }
  return notSaved()
}

// Everybody in the team moves an order forward. Cancelling, deleting and giving an order to somebody else is for admins.
const FOR_EVERYBODY = ['status', 'channel', 'tick', 'courier', 'courier-number', 'courier-again', 'pay']
const COURIER_NUMBER = /^\d+$/

export async function PATCH(request: Request) {
  const member = await getTeamMember()
  if (!member) return Response.json({ error: 'Team access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!isOrderId(body?.id)) return Response.json({ error: 'Invalid order id.' }, { status: 400 })
  if (!member.admin && !FOR_EVERYBODY.includes(body.action)) return Response.json({ error: 'Only an admin can do this.' }, { status: 403 })

  const db = createAdminClient()
  const { data, error: readError } = await db.from('website_orders').select('*').eq('id', body.id).maybeSingle()
  if (readError) return notSaved()
  const order = data as OrderRow | null
  if (!order) return Response.json({ error: 'Order not found.' }, { status: 404 })
  const now = new Date().toISOString()
  const by = member.user.email || 'admin'
  const wrong = (error: string, status = 400) => Response.json({ error }, { status })
  const NO_NAME = 'Choose your name at the top first, so that everybody sees who did this step.'
  if (order.deleted_at && body.action !== 'restore') return Response.json({ error: 'This order is in Deleted. Bring it back first.' }, { status: 409 })

  // The list on the screen can be old: the customer may have cancelled, or somebody else changed the order.
  if (typeof body.from === 'string' && body.from !== order.status) return changedMeanwhile(order)
  const save = async (change: Record<string, unknown>) => {
    // updated_at: two people who change the same order in one moment never lose the step or the payment of the other.
    const row = db.from('website_orders').update({ ...change, updated_at: now }).eq('id', order.id).eq('status', order.status)
    const { data: done, error } = await (order.updated_at ? row.eq('updated_at', order.updated_at) : row).select('id')
    if (error) console.error('Order change failed', error.code)
    if (error?.code === '23505') return Response.json({ error: 'The customer already has another open order with the same products.' }, { status: 409 })
    if (isMissingColumn(error)) return Response.json({ error: PAYMENT_SETUP }, { status: 503 })
    return error ? notSaved() : done?.length ? null : changedMeanwhile()
  }
  let problem: Response | null = null

  switch (body.action) {
    case 'status': {
      if (![...ORDER_STEPS, 'cancelled'].includes(body.status)) return Response.json({ error: 'Invalid status.' }, { status: 400 })
      if (!member.admin && (body.status === 'cancelled' || ['cancelled', 'delivered'].includes(order.status))) return wrong('Only an admin can cancel an order or change a finished one.', 403)
      if (body.status === stepOf(order.status)) return wrong(`This order is already "${STEP_NAMES[order.status]}".`, 409)
      const name = await workerName(member, body.who)
      if (!name) return wrong(NO_NAME)
      problem = await save({
        status: body.status, status_history: [...order.status_history, { status: body.status, at: now, by, name }],
        // The first person who works on the order has accepted it.
        ...(body.status === 'received' ? { claimed_by_phone: null, claimed_by_name: null, claimed_at: null } : body.status !== 'cancelled' && !order.claimed_by_name ? { claimed_by_name: name, claimed_at: now } : {}),
      })
      if (!problem && order.status === 'received' && body.status !== 'cancelled') after(() => orderTaken(order.order_number, name))
      break
    }
    case 'tick': {
      const tick = body.tick as OrderTick, on = body.on === true, name = await workerName(member, body.who)
      if (!ORDER_TICKS.includes(tick)) return wrong('Invalid tick.')
      if (!name) return wrong(NO_NAME)
      if (['received', 'cancelled'].includes(order.status)) return wrong('Accept the order first.', 409)
      if (on === !!tickOf(order.status_history, tick)) return changedMeanwhile(order)
      if (tick === 'courier' && !on && order.courier_id) {
        if (!COURIER_NUMBER.test(order.courier_id)) return wrong('Look in the portal of Nepal Can Move first, if this order is there.', 409)
        if (order.courier_status) return wrong('Nepal Can Move already has this parcel, so the tick stays.', 409)
      }
      problem = await save({ ...(tick === 'courier' && !on ? { courier_id: null } : {}), status_history: [...order.status_history, { status: on ? tick : `${tick}-off`, at: now, by, name }] })
      break
    }
    case 'pay': {
      const amount = Number(body.amount), method = body.method as PayMethod, name = await workerName(member, body.who), { due } = moneyOf(order)
      if (!name) return wrong(NO_NAME)
      if (!Object.hasOwn(PAY_METHODS, String(method))) return wrong('Choose how the customer paid.')
      if (['received', 'cancelled'].includes(order.status)) return wrong('Accept the order first.', 409)
      if (!due) return wrong('This order is paid already.', 409)
      if (!Number.isInteger(amount) || amount < 1 || amount > Math.ceil(due)) return wrong(`Write an amount from 1 to ${Math.ceil(due)}. That is what is still to pay.`)
      const payments: Payment[] = [...(order.payments || []), { amount, method, at: now, by, name }]
      problem = await save({ payments, payment_state: moneyOf({ ...order, payments }).state })
      break
    }
    case 'pay-undo': {
      // Only admins get here. The history keeps who took it away.
      const payments = (order.payments || []).slice(0, -1), last = order.payments?.at(-1), name = (await workerName(member, body.who)) || 'Admin'
      if (!last || last.at !== body.at) return changedMeanwhile(order)
      problem = await save({ payments, payment_state: moneyOf({ ...order, payments }).state, status_history: [...order.status_history, { status: 'payment-removed', at: now, by, name: `${name}: Rs. ${last.amount}` }] })
      break
    }
    case 'courier': {
      if (!courierReady()) return wrong('The key of Nepal Can Move is not in Vercel yet. Enter the order in their portal and write the number here.', 503)
      if (order.status === 'received' || !isOpenStatus(order.status)) return wrong('Accept the order first.', 409)
      if (order.courier_id) return wrong('This order was already sent to Nepal Can Move.', 409)
      const name = await workerName(member, body.who), branch = branchOf(String(body.branch || '')), { address } = splitLocation(order.location)
      const { due } = moneyOf(order)
      if (!name) return wrong(NO_NAME)
      if (!branch) return wrong('Choose a branch of Nepal Can Move from the list.')
      if (!Number.isInteger(body.cod) || body.cod < 0 || body.cod > due + 5000) return wrong('Check the money that Nepal Can Move collects from the customer.')
      // Only one person can send it, also when two press the button at the same moment.
      const { data: mine, error } = await db.from('website_orders').update({ courier_id: 'sending' }).eq('id', order.id).eq('status', order.status).is('courier_id', null).select('id')
      if (error) return notSaved()
      if (!mine?.length) return changedMeanwhile()
      const sent = await sendParcel({ name: order.customer_name, phone: order.customer_phone, cod: body.cod, address: [address, order.landmark && `near ${order.landmark}`].filter(Boolean).join(', ').slice(0, 250), branch, number: order.order_number, instruction: text(body.instruction, 200) })
      if ('error' in sent) {
        await db.from('website_orders').update({ courier_id: sent.unsure ? 'check' : null }).eq('id', order.id)
        return wrong(sent.error, 502)
      }
      // The number is the most important part: it is saved also when the order was changed meanwhile.
      const { error: lost } = await db.from('website_orders').update({ courier_id: sent.id, courier_status: '' }).eq('id', order.id)
      if (lost) return wrong(`The order is at Nepal Can Move with the number ${sent.id}, but it was not saved here. Please write it into this order.`, 503)
      problem = await save({ status_history: [...order.status_history, { status: 'courier', at: now, by, name }] })
      break
    }
    case 'courier-number': {
      const number = String(body.number || '').trim(), name = await workerName(member, body.who)
      if (!/^\d{1,12}$/.test(number)) return wrong('Write the order number of Nepal Can Move, only digits.')
      if (!name) return wrong(NO_NAME)
      if (['received', 'cancelled'].includes(order.status)) return wrong('Accept the order first.', 409)
      const { data: same } = await db.from('website_orders').select('order_number').eq('courier_id', number).neq('id', order.id).limit(1)
      if (same?.length) return wrong(`This number belongs to order ${same[0].order_number}.`, 409)
      problem = await save({ courier_id: number, courier_status: '', status_history: [...order.status_history, { status: 'courier', at: now, by, name }] })
      break
    }
    case 'courier-again': {
      // Somebody has looked in the portal and the order is not there.
      if (!['check', 'sending'].includes(order.courier_id || '')) return changedMeanwhile(order)
      problem = await save({ courier_id: null })
      break
    }
    case 'channel': {
      if (body.channel !== 'whatsapp' && body.channel !== 'website') return Response.json({ error: 'Invalid tag.' }, { status: 400 })
      if (['cancelled', 'delivered'].includes(order.status)) return Response.json({ error: 'This order is finished, so its tag stays.' }, { status: 409 })
      if (orderChannel(order.status_history) !== body.channel) problem = await save({ status_history: [...(order.status_history || []), { status: body.channel, at: now, by }] })
      break
    }
    case 'delete':
    case 'restore': {
      const deleting = body.action === 'delete'
      const { error } = await db.from('website_orders').update({
        deleted_at: deleting ? now : null, deleted_by: deleting ? by : null,
        // The customer may order the same products again after the team removed the order.
        ...(deleting ? { once_key: null } : {}),
        status_history: [...order.status_history, { status: deleting ? 'deleted' : 'restored', at: now, by }], updated_at: now,
      }).eq('id', order.id)
      if (error) return Response.json({ error: isMissingColumn(error) ? SETUP_NEEDED : 'The order could not be changed. Please try again.' }, { status: 503 })
      break
    }
    case 'resend': {
      if (order.claimed_by_phone) return Response.json({ error: 'This order is already accepted. Release it first.' }, { status: 409 })
      after(() => alertAgain(order.id).catch(() => console.error('Resend failed')))
      break
    }
    case 'assign': {
      const chosen = (await readTeam().catch(() => [])).find((person) => person.phone && person.phone === String(body.phone || '').replace(/\D/g, '')), staff = chosen && { phone: chosen.phone, name: chosen.full_name }
      if (!staff) return Response.json({ error: 'Unknown staff number.' }, { status: 400 })
      if (['cancelled', 'delivered'].includes(order.status)) return Response.json({ error: 'This order is finished, so nobody has to take it.' }, { status: 409 })
      problem = await save({
        claimed_by_phone: staff.phone, claimed_by_name: staff.name, claimed_at: now,
        status: order.status === 'received' ? 'accepted' : order.status,
        status_history: [...order.status_history, { status: 'assigned', at: now, by: `${by} → ${staff.name}` }],
      })
      break
    }
    case 'release': {
      if (['cancelled', 'delivered'].includes(order.status)) return Response.json({ error: 'This order is finished, so nobody has to take it.' }, { status: 409 })
      problem = await save({
        claimed_by_phone: null, claimed_by_name: null, claimed_at: null, status: 'received',
        status_history: [...order.status_history, { status: 'released', at: now, by }],
      })
      break
    }
    default:
      return Response.json({ error: 'Unknown action.' }, { status: 400 })
  }
  return problem || Response.json({ success: true })
}

/** Deletes one order forever. Only an order that is already in Deleted, so one wrong click never loses an order. */
export async function DELETE(request: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!isOrderId(body?.id)) return Response.json({ error: 'Invalid order id.' }, { status: 400 })
  const { data, error } = await createAdminClient().from('website_orders').delete().eq('id', body.id).not('deleted_at', 'is', null).select('id')
  if (error) return Response.json({ error: isMissingColumn(error) ? SETUP_NEEDED : 'The order could not be deleted. Please try again.' }, { status: 503 })
  if (!data?.length) return Response.json({ error: 'This order is not in Deleted any more. Refresh the list.' }, { status: 409 })
  return Response.json({ success: true })
}
