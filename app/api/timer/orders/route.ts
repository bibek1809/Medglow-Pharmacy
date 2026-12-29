import { mailWaitingOrders } from '@/lib/orders'

export const dynamic = 'force-dynamic'

let lastRun = 0
const answer = (body: object, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/**
 * An event in Supabase opens this while an order waits (supabase/migrations/20261230000000_order_mail_event.sql).
 * It takes no input, shows no data and never sends the same email twice, so it is harmless if somebody else opens it.
 */
export async function GET() {
  if (Date.now() - lastRun < 3_000) return answer({ success: true })
  lastRun = Date.now()
  try {
    await mailWaitingOrders()
    return answer({ success: true })
  } catch (error) {
    console.error('Waiting orders could not be checked', error instanceof Error ? error.message : 'unknown error')
    return answer({ error: 'The orders could not be checked' }, 503)
  }
}
