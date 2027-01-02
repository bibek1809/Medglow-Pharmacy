import { text } from '@/lib/form-input'
import { allow, broken, coverApprovedLeave, fail, isId, mailLeaveDecision, mailLeaveRequest, mayDecide, ONLY_SUPER, personName, readCollected, readHolidays, readLeave, readSchedules, reply, useCollected } from '@/lib/staff'
import { staffMonths } from '@/lib/staff-months'
import { addDays, HALVES, isDay, leaveDays, nepalDay, shiftFinder, showDays, type Employee, type Half, type Leave } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

const OPEN = ['waiting', 'approved']

export async function POST(request: Request) {
  const access = await allow(request, 'employee')
  if (!access.ok) return access.response
  const { person, db } = access
  const me = person.employee!
  const body = await request.json().catch(() => null)
  const half = (body?.half || '') as Half, start = body?.start, end = half ? start : body?.end, reason = text(body?.reason, 500)
  if (!Object.hasOwn(HALVES, String(half))) return fail('Please choose a full or a half day.')
  if (!isDay(start) || !isDay(end)) return fail('Please choose the dates.')
  if (end < start) return fail('The last day is before the first day.')
  const today = nepalDay()
  if (start < addDays(today, -30)) return fail('This is more than 30 days ago. Please talk to your admin.')
  if (end > staffMonths(today).end) return fail('You can ask for leave up to the end of next month.')
  if (start < me.joined_on) return fail('This is before your first working day.')
  if (reason.length < 3) return fail('Please write the reason in a few words.')
  try {
    const [holidays, schedules, leaves] = await Promise.all([readHolidays(db, start, end), readSchedules(db, start, end), readLeave(db, start, end, me.id)])
    const shiftOf = shiftFinder(me, schedules)
    const days = leaveDays(start, end, half, (day) => shiftOf(day) === 'off', new Set(holidays.map((holiday) => holiday.day)))
    if (!days) return fail('These days are already free: your day off or a public holiday.')
    if (days > 120) return fail('This is very long. Please talk to your admin.')
    const open = leaves.filter((leave) => OPEN.includes(leave.status))
    // The first and the second half of one day can be two requests.
    if (open.some((leave) => leave.start_date <= end && leave.end_date >= start && !(half && leave.half && leave.half !== half))) return fail('You already have leave or a request for one of these days.', 409)
    const kind = body?.collected === true ? 'collected' : 'annual'
    if (kind === 'collected') {
      const { left } = (await readCollected(db, me.id))(me.id)
      if (days > left) return fail(`You have ${showDays(Math.max(0, left))} collected, but this is ${showDays(days)}. Choose fewer days, or ask without the collected days.`, 409)
    }
    const { count, error: countError } = await db.from('staff_leave').select('id', { count: 'exact', head: true }).eq('employee_id', me.id).gte('created_at', new Date(Date.now() - 86_400_000).toISOString())
    if (countError) throw countError
    if ((count || 0) >= 10) return fail('You sent 10 requests today. Please talk to your head.', 429)
    const { data, error } = await db.from('staff_leave').insert({ employee_id: me.id, kind, half, start_date: start, end_date: end, days, reason }).select('*').single()
    if (error?.code === '23505') return fail('This request was already sent.', 409)
    if (error) throw error
    const mailed = await mailLeaveRequest(db, me, { ...(data as Leave), days }).catch(() => false)
    return reply({ success: true, days, mailed }, 201)
  } catch (error) { return broken('leave not saved', error) }
}

/** approve or reject: a head or the super admin. cancel: the person who asked. */
export async function PATCH(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person, db } = access
  const body = await request.json().catch(() => null)
  const action = body?.action, note = text(body?.note, 300)
  if (!isId(body?.id) || !['approve', 'reject', 'cancel'].includes(action)) return fail('Invalid request.')
  try {
    const { data, error } = await db.from('staff_leave').select('*, employees(id, full_name, email, level)').eq('id', body.id).maybeSingle()
    if (error) throw error
    const row = data as (Leave & { employees: Pick<Employee, 'id' | 'full_name' | 'email' | 'level'> }) | null
    const own = !!row && person.employee?.id === row.employee_id
    if (!row || (!own && !person.approver)) return fail('This request was not found.', 404)
    if (action === 'cancel') {
      if (!own) return fail('Only the person who asked can cancel it.', 409)
      if (!OPEN.includes(row.status) || (row.status === 'approved' && row.start_date <= nepalDay())) return fail('This leave cannot be cancelled any more. Please talk to your head.', 409)
    } else if (!mayDecide(person, row.employees)) return fail(own ? 'Someone else has to decide about your own leave.' : person.admin ? ONLY_SUPER : 'The super admin decides about the leave of a head.', 409)
    const status = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'cancelled'
    // Only when nobody else was faster.
    const { data: changed, error: updateError } = await db.from('staff_leave')
      .update({ status, ...(action === 'cancel' ? {} : { decided_by: personName(person), decided_at: new Date().toISOString(), decision_note: note }) })
      .eq('id', row.id).eq('status', action === 'cancel' ? row.status : 'waiting').select('id')
    if (updateError) throw updateError
    if (!changed?.length) return fail('Somebody already answered this request. Refresh the page.', 409)
    // Used days are taken from the collected ones, and come back when the leave is cancelled.
    if (action !== 'reject') await useCollected(db, { ...row, days: Number(row.days) }, action === 'approve')
    const mailed = action === 'cancel' ? undefined : await mailLeaveDecision(row.employees, { ...row, days: Number(row.days), status, decision_note: note }, personName(person)).catch(() => false)
    // The leave stays approved if this does not work. Then the approver is told to look at the schedule.
    const schedule = action === 'approve' ? await coverApprovedLeave(db, { ...row, days: Number(row.days), status: 'approved' }).catch((problem) => { broken('schedule not changed after leave', problem); return null }) : undefined
    return reply({ success: true, mailed, schedule })
  } catch (error) { return broken('leave not changed', error) }
}
