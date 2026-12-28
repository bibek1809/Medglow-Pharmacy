import { cleanOldRecords, ensureSchedules, mailOpenClashes, mailSaturdaySchedule, mailWishReminder, reply } from '@/lib/staff'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

let lastRun = 0

/**
 * Three events in Supabase open this (supabase/migrations/20261228220000_event_times.sql), in Nepal time:
 * Friday 8 am: asks all employees by email for their wishes. Friday 9 pm: tells the super admin which wishes clash. Saturday 10 am: it makes the schedule of the next week if nobody has made it, sends it to all employees by email,
 * and deletes staff records older than three months.
 * It takes no input, shows no data and changes nothing the second time, so it is harmless if somebody else opens it.
 */
export async function GET() {
  if (Date.now() - lastRun < 60_000) return reply({ success: true })
  lastRun = Date.now()
  try {
    const db = createAdminClient()
    await cleanOldRecords(db)
    await ensureSchedules(db)
    await mailWishReminder(db)
    await mailOpenClashes(db)
    await mailSaturdaySchedule(db)
    return reply({ success: true })
  } catch (error) {
    lastRun = 0
    console.error('The timer failed', (error as { code?: string })?.code || (error instanceof Error ? error.message : 'unknown error'))
    return reply({ error: 'The timer failed' }, 503)
  }
}
