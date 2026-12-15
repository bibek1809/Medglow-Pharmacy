import { createAdminClient } from '@/lib/supabase/server'
import { STATUS_LABELS, type OrderStatus } from '@/lib/orders'

export const dynamic = 'force-dynamic'

// Customer order tracking: needs both the order number and the phone number used for the order.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const orderNumber = String(body?.orderNumber || '').trim().toUpperCase().slice(0, 30)
  const digits = String(body?.phone || '').replace(/\D/g, '').replace(/^977/, '')
  if (!/^MG-\d{6}-[A-Z0-9]{4}$/.test(orderNumber) || !/^9[78]\d{8}$/.test(digits)) {
    return Response.json({ error: 'Enter your order number (MG-…) and the mobile number used for the order.' }, { status: 400 })
  }
  const { data } = await createAdminClient()
    .from('website_orders')
    .select('order_number,status,status_history,items,subtotal,created_at')
    .eq('order_number', orderNumber)
    .eq('customer_phone', `977${digits}`)
    .maybeSingle()
  if (!data) return Response.json({ error: 'No order found with those details.' }, { status: 404 })
  return Response.json({
    orderNumber: data.order_number,
    status: data.status,
    statusLabel: STATUS_LABELS[data.status as OrderStatus] || data.status,
    items: data.items,
    subtotal: data.subtotal,
    createdAt: data.created_at,
    history: ((data.status_history as { status: string; at: string }[]) || []).map((entry) => ({ status: entry.status, at: entry.at })),
  })
}
