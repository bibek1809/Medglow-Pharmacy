import { after } from 'next/server'
import { text } from '@/lib/form-input'
import { allow, broken, ensureSchedules, fail, mailNewClash, mailSchedule, personName, readEmployees, readHolidays, readLeave, readSchedules, readWishes, reply, teamOf } from '@/lib/staff'
import { nepaliLabel, staffMonths } from '@/lib/staff-months'
import { hasDayOff, HEAD_OFF_FROM, isPlanFor, weekEnd } from '@/lib/staff-schedule'
import { addDays, isDay, isScheduleMailed, isWeekDue, nepalDay, weekDays, weekOf, wishesCloseAt, type Plan } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

// Last month, this month and next month.
function weeksFor(today: string) {
  const months = staffMonths(today)
  return { first: weekOf(months.start), last: weekOf(months.end) }
}
const isWeek = (value: unknown): value is string => isDay(value) && weekOf(value) === value

/** The schedule of one week. Everybody on the staff list sees who works when. Wishes and their notes: your own, or all if you make the schedule. */
export async function GET(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person, db } = access
  try {
    await ensureSchedules(db)
    const today = nepalDay(), current = weekOf(today)
    const wanted = new URL(request.url).searchParams.get('week')
    const { first, last } = weeksFor(today)
    const week = isWeek(wanted) && wanted >= first && wanted <= last ? wanted : current
    const [staff, schedules, wishes, leaves, holidays] = await Promise.all([readEmployees(db), readSchedules(db, week, week), readWishes(db, week), readLeave(db, week, weekEnd(week)), readHolidays(db, week, weekEnd(week))])
    const schedule = schedules[0] || null
    const team = staff.filter((row) => (row.is_active && row.joined_on <= weekEnd(week)) || schedule?.plan[row.id])
    return reply({
      today, week, current, first, last, canChange: person.admin || (person.approver && !isWeekDue(week)), days: weekDays(week).map((day) => ({ day, nepali: nepaliLabel(day), holiday: holidays.find((holiday) => holiday.day === day)?.name || '' })),
      me: person.employee?.id || null, planner: person.planner, admin: person.admin,
      wishesOpen: (person.planner || !!person.employee) && week > current && !isWeekDue(week) && !schedule, closesAt: wishesCloseAt(week),
      schedule, team: team.map((row) => ({ id: row.id, name: row.full_name, level: row.level, weekly_off: row.weekly_off, joined_on: row.joined_on, on_probation: person.planner && row.on_probation })),
      leaves: leaves.filter((leave) => leave.status === 'approved').map(({ employee_id, start_date, end_date, half, status }) => ({ employee_id, start_date, end_date, half, status })),
      wishes: wishes.filter((wish) => person.planner || wish.employee_id === person.employee?.id),
    })
  } catch (error) { return broken('schedule not read', error) }
}

/** Saves a wish for a coming week until Friday night: your own, or anybody's for a senior, a head or an admin. Once a schedule is published, nobody can change a wish of that week. */
export async function POST(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { db, person } = access
  const body = await request.json().catch(() => null)
  if (!person.planner && body?.employee_id !== person.employee?.id) return fail('You can only send your own wish.', 409)
  const today = nepalDay(), week = body?.week, day_off = body?.day_off ?? null
  if (!isWeek(week) || week <= weekOf(today) || week > weeksFor(today).last) return fail('Please choose a coming week.')
  if (day_off !== null && !(Number.isInteger(day_off) && day_off >= 0 && day_off <= 6)) return fail('Please choose the day off again.')
  if (typeof body.shifts !== 'string' || !/^[AME]{7}$/.test(body.shifts)) return fail('Please choose the shifts again.')
  if (isWeekDue(week)) return fail('Wishes for this week are closed. They close on Friday night.', 409)
  try {
    if ((await readSchedules(db, week, week)).length) return fail('The schedule for this week is already published, so wishes are closed. Only a head or an admin can change the schedule.', 409)
    const team = teamOf(await readEmployees(db, true), week), member = team.find((row) => row.id === body.employee_id)
    if (!member) return fail('This person is not on the staff list for this week. Refresh the page.', 409)
    if (day_off !== null && !hasDayOff(member, team)) return fail(member.level === 'head' ? `A head can have a day off when there are at least ${HEAD_OFF_FROM} other employees who are not on probation.` : `${member.full_name} has no weekly day off. Use leave instead.`, 409)
    const wish = { day_off, shifts: body.shifts, note: text(body.note, 200), updated_at: new Date().toISOString() }
    // created_at stays the same after a change, so changing a note does not lose the place in the queue.
    const { data, error } = await db.from('staff_wishes').select('day_off, shifts').eq('employee_id', member.id).eq('week_start', week).maybeSingle()
    if (error) throw error
    const { error: saveError } = data
      ? await db.from('staff_wishes').update({ ...wish, ...(data.day_off !== day_off ? { created_at: wish.updated_at } : {}) }).eq('employee_id', member.id).eq('week_start', week)
      : await db.from('staff_wishes').upsert({ ...wish, employee_id: member.id, week_start: week })
    if (saveError) throw saveError
    // The email goes out after the answer, so nobody waits for it and a problem with it never loses the wish.
    after(() => mailNewClash(db, week, member.id, data).catch((problem) => console.error('Clash email not sent', problem?.code || 'unknown error')))
    return reply({ success: true })
  } catch (error) { return broken('wish not saved', error) }
}

/** Publishes the schedule of a week, which closes the wishes. Heads until the Friday before it, admins always. */
export async function PUT(request: Request) {
  const access = await allow(request, 'approver')
  if (!access.ok) return access.response
  const { db, person } = access
  const body = await request.json().catch(() => null)
  const today = nepalDay(), current = weekOf(today), week = body?.week, { first, last } = weeksFor(today)
  if (!isWeek(week) || week > last || week < first) return fail('Please choose the week again.')
  if (!person.admin && isWeekDue(week)) return fail('From Saturday only an admin can change this schedule.', 409)
  try {
    const team = teamOf(await readEmployees(db, true), week), ids = team.map((row) => row.id)
    if (!team.length) return fail('Nobody is on the staff list for this week.', 409)
    if (!isPlanFor(body.plan, ids)) return fail('The staff list has changed. Refresh the page and try again.', 409)
    const [old] = await readSchedules(db, week, week)
    if ((old?.updated_at || null) !== (body.version || null)) return fail('Somebody else just saved this schedule. Refresh the page to see it.', 409)
    const plan: Plan = { ...(old?.plan || {}) }
    for (const id of ids) plan[id] = body.plan[id]
    const row = { plan, automatic: false, made_by: personName(person), updated_at: new Date().toISOString() }
    const { data, error } = old
      ? await db.from('staff_schedules').update(row).eq('week_start', week).eq('updated_at', old.updated_at).select('week_start')
      : await db.from('staff_schedules').insert({ ...row, week_start: week }).select('week_start')
    if (error?.code === '23505' || (!error && !data?.length)) return fail('Somebody else just saved this schedule. Refresh the page to see it.', 409)
    if (error) throw error
    // The email with the schedule goes out on Saturday at 10 am. Only a change after that is sent at once.
    const later = !isScheduleMailed(week)
    const mailed = later || week < current ? undefined : await mailSchedule(team, week, plan, personName(person)).catch(() => false)
    return reply({ success: true, mailed, later })
  } catch (error) { return broken('schedule not saved', error) }
}
