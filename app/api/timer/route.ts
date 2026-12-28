import { cleanOldRecords, ensureSchedules, reply } from '@/lib/staff'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

let lastRun = 0

/**
 * An event in Supabase opens this every Saturday around 6 am in Nepal (supabase/migrations/20261228120000_saturday_event.sql).
 * It makes the schedule of the next week if nobody has made it, and deletes staff records older than three months.
 * It takes no input, shows no data and changes nothing the second time, so it is harmless if somebody else opens it.
 */
export async function GET() {
  if (Date.now() - lastRun < 60_000) return reply({ success: true })
  lastRun = Date.now()
  try {
    const db = createAdminClient()
    await cleanOldRecords(db)
    await ensureSchedules(db)
    return reply({ success: true })
  } catch (error) {
    lastRun = 0
    console.error('The Saturday timer failed', (error as { code?: string })?.code || 'unknown error')
    return reply({ error: 'The timer failed' }, 503)
  }
}
