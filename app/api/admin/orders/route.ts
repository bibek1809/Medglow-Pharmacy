import { after } from 'next/server'
import { getAdminUser } from '@/lib/admin-auth'
import { dispatchOrderAlerts, ORDER_STATUSES, type OrderRow } from '@/lib/orders'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'
import { getStaff, sendTakenNotice } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const status = new URL(request.url).searchParams.get('status')
  let query = createAdminClient().from('website_orders').select('*').order('created_at', { ascending: false }).limit(300)
  if (status && (ORDER_STATUSES as readonly string[]).includes(status)) query = query.eq('status', status)
  const { data, error } = await query
  if (error) return Response.json({ error: 'Unable to load orders. Has the orders migration been run in Supabase?' }, { status: 503 })
  return Response.json({ orders: data, staff: getStaff() })
}

export async function PATCH(request: Request) {
  const admin = await getAdminUser()
  if (!admin) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) return Response.json({ error: 'Invalid order id.' }, { status: 400 })

  const db = createAdminClient()
  const { data } = await db.from('website_orders').select('*').eq('id', body.id).single()
  const order = data as OrderRow | null
  if (!order) return Response.json({ error: 'Order not found.' }, { status: 404 })
  const now = new Date().toISOString()
  const by = admin.email || 'admin'

  switch (body.action) {
    case 'status': {
      if (!(ORDER_STATUSES as readonly string[]).includes(body.status)) return Response.json({ error: 'Invalid status.' }, { status: 400 })
      await db.from('website_orders').update({ status: body.status, status_history: [...order.status_history, { status: body.status, at: now, by }], updated_at: now }).eq('id', order.id)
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
      await db.from('website_orders').update({
        claimed_by_phone: staff.phone, claimed_by_name: staff.name, claimed_at: now,
        status: order.status === 'received' ? 'accepted' : order.status,
        status_history: [...order.status_history, { status: 'assigned', at: now, by: `${by} → ${staff.name}` }], updated_at: now,
      }).eq('id', order.id)
      after(() => Promise.all(getStaff().filter((person) => person.phone !== staff.phone).map((person) => sendTakenNotice(person.phone, order.order_number, staff.name))).catch(() => undefined))
      break
    }
    case 'release': {
      await db.from('website_orders').update({
        claimed_by_phone: null, claimed_by_name: null, claimed_at: null, status: 'received',
        status_history: [...order.status_history, { status: 'released', at: now, by }], updated_at: now,
      }).eq('id', order.id)
      break
    }
    default:
      return Response.json({ error: 'Unknown action.' }, { status: 400 })
  }
  return Response.json({ success: true })
}
