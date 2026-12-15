import { getAdminUser } from '@/lib/admin-auth'
import { dispatchOrderAlerts, newOrderNumber } from '@/lib/orders'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'
import { checkConnection, getStaff, isWhatsAppConfigured, subscribeApp, waConfig } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  // Never return secret values, only whether they are set.
  return Response.json({
    configured: isWhatsAppConfigured(),
    checks: {
      WHATSAPP_TOKEN: !!waConfig.token,
      WHATSAPP_PHONE_NUMBER_ID: !!waConfig.phoneNumberId,
      WHATSAPP_BUSINESS_ACCOUNT_ID: !!waConfig.wabaId,
      WHATSAPP_WEBHOOK_VERIFY_TOKEN: !!waConfig.verifyToken,
      META_APP_SECRET: !!waConfig.appSecret,
      STAFF_WHATSAPP_NUMBERS: getStaff().length > 0,
    },
    templates: { alert: waConfig.templateAlert, taken: waConfig.templateTaken, language: waConfig.templateLang },
    staff: getStaff(),
    webhookUrl: 'https://medglowpharmacy.com.np/api/whatsapp/webhook',
  })
}

export async function POST(request: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (body?.action === 'check') return Response.json(await checkConnection())
  if (body?.action === 'subscribe') return Response.json(await subscribeApp())
  if (body?.action === 'test') {
    const db = createAdminClient()
    const now = new Date().toISOString()
    const { data, error } = await db.from('website_orders').insert({
      order_number: `TEST-${newOrderNumber().slice(3)}`,
      customer_name: 'Test Customer',
      customer_phone: '9779800000000',
      location: 'Dadhikot (test order, ignore)',
      items: [{ id: 'test', slug: 'test', name: 'Test product', size: '', price: 100, quantity: 1 }],
      subtotal: 100,
      is_test: true,
      status_history: [{ status: 'received', at: now }],
    }).select('id,order_number').single()
    if (error || !data) return Response.json({ ok: false, message: 'Could not create the test order. Run the orders migration in Supabase first.' })
    await dispatchOrderAlerts(data.id)
    const { data: result } = await db.from('website_orders').select('alert_status,alert_results').eq('id', data.id).single()
    return Response.json({ ok: result?.alert_status === 'sent', message: `Test order ${data.order_number}: ${result?.alert_status}`, results: result?.alert_results })
  }
  return Response.json({ ok: false, message: 'Unknown action' }, { status: 400 })
}
