import { after } from 'next/server'
import { getAdminUser, getViewer } from '@/lib/admin-auth'
import { dispatchOrderAlerts, mailWaitingOrders, ORDER_STATUSES, type OrderRow } from '@/lib/orders'
import { orderChannel } from '@/lib/order-channel'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'
import { getStaff, sendTakenNotice } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

const DELIVERED_STAYS_MS = 2 * 86_400_000 // then a delivered order moves to Deleted by itself
const DELETED_STAYS_MS = 7 * 86_400_000 // then an order in Deleted is erased and cannot come back
const SETUP_NEEDED = 'Deleting orders is not set up yet. Please run the script 20261226000000_deleted_orders.sql in Supabase first.'
/** The database does not know the column yet: the script was not run. */
const isMissingColumn = (error: { code?: string } | null) => error?.code === '42703' || error?.code === 'PGRST204'
const SALES_SETUP = 'The sales record is not set up yet. Please run the script 20261229100000_sales_record.sql in Supabase first.'
const isOrderId = (id: unknown): id is string => typeof id === 'string' && /^[0-9a-f-]{36}$/i.test(id)

export async function GET(request: Request) {
  if (!(await getViewer())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const status = new URL(request.url).searchParams.get('status')
  const db = createAdminClient()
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
  if (status === 'deleted') {
    const { data, error } = await list().not('deleted_at', 'is', null).order('deleted_at', { ascending: false })
    if (error) return Response.json({ error: isMissingColumn(error) ? SETUP_NEEDED : 'Unable to load the deleted orders. Please try again.' }, { status: 503 })
    return Response.json({ orders: data, staff: getStaff() })
  }

  const { error: moveError } = await db.from('website_orders')
    .update({ deleted_at: new Date(now).toISOString(), deleted_by: 'automatic' })
    .eq('status', 'delivered').is('deleted_at', null).lt('updated_at', new Date(now - DELIVERED_STAYS_MS).toISOString())
  if (moveError && !isMissingColumn(moveError)) console.error('Delivered orders could not be moved', moveError.code)

  const newest = () => {
    const query = list().order('created_at', { ascending: false })
    return status && (ORDER_STATUSES as readonly string[]).includes(status) ? query.eq('status', status) : query
  }
  let { data, error } = await newest().is('deleted_at', null)
  if (isMissingColumn(error)) ({ data, error } = await newest())
  if (error) return Response.json({ error: 'Unable to load orders. Has the orders migration been run in Supabase?' }, { status: 503 })
  // Also without the event in Supabase, the email goes out when somebody of the team opens the website.
  after(() => mailWaitingOrders().catch(() => console.error('Waiting orders could not be checked')))
  return Response.json({ orders: data, staff: getStaff() })
}

const notSaved = () => Response.json({ error: 'The change was not saved. Please try again.' }, { status: 503 })
const changedMeanwhile = (order?: OrderRow) => Response.json({ error: order?.status === 'cancelled' && order.status_history?.findLast((entry) => entry.status === 'cancelled')?.by === 'customer' ? `The customer cancelled order ${order.order_number}. Please do not send it.` : 'This order was changed a moment ago. Please look at it again.' }, { status: 409 })

export async function PATCH(request: Request) {
  const admin = await getAdminUser()
  if (!admin) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!isOrderId(body?.id)) return Response.json({ error: 'Invalid order id.' }, { status: 400 })

  const db = createAdminClient()
  const { data, error: readError } = await db.from('website_orders').select('*').eq('id', body.id).maybeSingle()
  if (readError) return notSaved()
  const order = data as OrderRow | null
  if (!order) return Response.json({ error: 'Order not found.' }, { status: 404 })
  const now = new Date().toISOString()
  const by = admin.email || 'admin'
  if (order.deleted_at && body.action !== 'restore') return Response.json({ error: 'This order is in Deleted. Bring it back first.' }, { status: 409 })

  // The list on the screen can be old: the customer may have cancelled, or somebody else changed the order.
  if (typeof body.from === 'string' && body.from !== order.status) return changedMeanwhile(order)
  const save = async (change: Record<string, unknown>) => {
    const { data: done, error } = await db.from('website_orders').update({ ...change, updated_at: now }).eq('id', order.id).eq('status', order.status).select('id')
    if (error) console.error('Order change failed', error.code)
    if (error?.code === '23505') return Response.json({ error: 'The customer already has another open order with the same products.' }, { status: 409 })
    return error ? notSaved() : done?.length ? null : changedMeanwhile()
  }
  let problem: Response | null = null

  switch (body.action) {
    case 'status': {
      if (!(ORDER_STATUSES as readonly string[]).includes(body.status)) return Response.json({ error: 'Invalid status.' }, { status: 400 })
      problem = await save({ status: body.status, status_history: [...order.status_history, { status: body.status, at: now, by }] })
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
      after(() => dispatchOrderAlerts(order.id).catch((error) => console.error('Resend failed', error)))
      break
    }
    case 'assign': {
      const staff = getStaff().find((person) => person.phone === String(body.phone || '').replace(/\D/g, ''))
      if (!staff) return Response.json({ error: 'Unknown staff number.' }, { status: 400 })
      if (['cancelled', 'delivered'].includes(order.status)) return Response.json({ error: 'This order is finished, so nobody has to take it.' }, { status: 409 })
      problem = await save({
        claimed_by_phone: staff.phone, claimed_by_name: staff.name, claimed_at: now,
        status: order.status === 'received' ? 'accepted' : order.status,
        status_history: [...order.status_history, { status: 'assigned', at: now, by: `${by} → ${staff.name}` }],
      })
      if (!problem) after(() => Promise.all(getStaff().filter((person) => person.phone !== staff.phone).map((person) => sendTakenNotice(person.phone, order.order_number, staff.name))).catch(() => undefined))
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
