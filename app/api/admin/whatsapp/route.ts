import { getAdminUser } from '@/lib/admin-auth'
import { alertOnWhatsApp, readAlerts, readTeam } from '@/lib/team-alerts'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { checkConnection, isWhatsAppConfigured, subscribeApp, waConfig } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

export async function GET() {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const [team, { on }] = await Promise.all([readTeam().catch(() => []), readAlerts().catch(() => ({ on: [] as string[] }))])
  const staff = team.filter((person) => person.phone && on.includes(person.id)).map((person) => ({ phone: person.phone, name: person.full_name }))
  // Never return secret values, only whether they are set.
  return Response.json({
    configured: isWhatsAppConfigured(),
    checks: {
      WHATSAPP_TOKEN: !!waConfig.token,
      WHATSAPP_PHONE_NUMBER_ID: !!waConfig.phoneNumberId,
      WHATSAPP_ALERT_NUMBER: !!waConfig.alertNumber,
      WHATSAPP_BUSINESS_ACCOUNT_ID: !!waConfig.wabaId,
      WHATSAPP_WEBHOOK_VERIFY_TOKEN: !!waConfig.verifyToken,
      // One of the two is enough. The app secret is the safer one.
      ...(waConfig.appSecret || !waConfig.webhookKey ? { META_APP_SECRET: !!waConfig.appSecret } : { WHATSAPP_WEBHOOK_KEY: true }),
    },
    templates: { alert: 'team_order_alert', taken: 'team_notice', language: waConfig.templateLang },
    staff,
    webhookUrl: `https://medglowpharmacy.com.np/api/whatsapp/webhook${!waConfig.appSecret && waConfig.webhookKey ? '?key=YOUR_PRIVATE_KEY' : ''}`,
  })
}

export async function POST(request: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (body?.action === 'check') return Response.json(await checkConnection())
  if (body?.action === 'subscribe') return Response.json(await subscribeApp())
  if (body?.action === 'test') {
    const { results } = await alertOnWhatsApp(await readTeam().catch(() => []), { title: 'Test alert', facts: [['Order', 'Test'], ['Name', 'Test Customer'], ['Total', 'Rs. 100']], items: ['1 x Test product: Rs. 100'], note: 'This is only a test. Please do nothing.', ref: 't:test' })
    const sent = results.filter((result) => result.ok).length
    return Response.json({ ok: results.length > 0 && sent === results.length, message: results.length ? `Test alert sent to ${sent} of ${results.length}.` : 'Nobody has switched on alerts yet. Do it in HRIS, under Notifications.', results })
  }
  return Response.json({ ok: false, message: 'Unknown action' }, { status: 400 })
}
