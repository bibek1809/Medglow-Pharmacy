import { cleanOldRecords, ensureSchedules, mailOpenClashes, mailSaturdaySchedule, mailWishReminder, reply } from '@/lib/staff'
import { cleanSentMail } from '@/lib/mail-clean'
import { noteTimer } from '@/lib/notices'
import { nepalDay } from '@/lib/staff-types'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

let lastRun = 0
let cleanedOn = ''

/**
 * Three events in Supabase open this (supabase/migrations/20261228220000_event_times.sql), in Nepal time:
 * Friday 8 am: asks all employees by email for their wishes. Friday 9 pm: tells the super admin which wishes clash. Saturday 10 am: it makes the schedule of the next week if nobody has made it, sends it to all employees by email,
 * moves the website's own sent emails older than 30 days to the Gmail Trash, and deletes staff records older than three months.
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
    await noteTimer()
    const today = nepalDay()
    if (new Date(`${today}T00:00:00Z`).getUTCDay() === 6 && cleanedOn !== today) {
      cleanedOn = today
      // Tidying up may never stop the emails that people wait for.
      const moved = await cleanSentMail().catch((error) => { cleanedOn = ''; console.error('Old emails could not be tidied up:', error instanceof Error ? error.message : 'unknown error'); return null })
      if (moved) console.log('Old website emails moved to Trash:', moved)
    }
    return reply({ success: true })
  } catch (error) {
    lastRun = 0
    console.error('The timer failed', (error as { code?: string })?.code || (error instanceof Error ? error.message : 'unknown error'))
    // The words are ours for an email that failed. Anything else is only a general problem for the admin page.
    await noteTimer(error instanceof Error && /email was not sent$/.test(error.message) ? error.message : 'the website could not finish it')
    return reply({ error: 'The timer failed' }, 503)
  }
}
