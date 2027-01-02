import { after } from 'next/server'
import { allow, broken, cleanOldRecords, fail, isId, ONLY_SUPER, personName, readAttendance, readEmployees, readHolidays, readLeave, readSchedules, readSettings, reply, settleDays } from '@/lib/staff'
import { nepaliLabel, recentPeriods } from '@/lib/staff-months'
import { isDay, nepalDay, nepalTime, shiftFinder, summarise } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

/** One month of everybody, or the days of one person. */
export async function GET(request: Request) {
  const access = await allow(request, 'admin')
  if (!access.ok) return access.response
  const { db, person } = access
  const query = new URL(request.url).searchParams
  try {
    const today = nepalDay(), settings = await readSettings(db)
    await cleanOldRecords(db)
    const periods = recentPeriods(today, 2)
    const period = periods.find((item) => item.key === query.get('month')) || periods[0]
    const one = query.get('employee')
    const [staff, attendance, leaves, holidays, schedules] = await Promise.all([readEmployees(db), readAttendance(db, period.start, period.end, isId(one) ? one : undefined), readLeave(db, period.start, period.end, isId(one) ? one : undefined), readHolidays(db, period.start, period.end), readSchedules(db, period.start, period.end)])
    const days = new Set(holidays.map((holiday) => holiday.day))
    const people = staff.filter((row) => row.joined_on <= period.end && (row.is_active || attendance.some((item) => item.employee_id === row.id))).map((row) => ({
      id: row.id, name: row.full_name, jobTitle: row.job_title,
      summary: summarise({ employee: row, start: period.start, end: period.end < today ? period.end : today, today, hoursPerDay: settings.hours_per_day, attendance: attendance.filter((item) => item.employee_id === row.id), leaves: leaves.filter((item) => item.employee_id === row.id), holidays: days, shiftOf: shiftFinder(row, schedules) }),
    }))
    return reply({ today, periods, period: period.key, people, canCorrect: person.roles, days: isId(one) ? attendance.map((row) => ({ ...row, nepali: nepaliLabel(row.work_date), shift: shiftFinder(staff.find((item) => item.id === row.employee_id)!, schedules)(row.work_date) })) : [], })
  } catch (error) { return broken('attendance not read', error) }
}

/** Writes the right times for one day, for example when somebody forgot to check out. */
export async function PUT(request: Request) {
  const access = await allow(request, 'admin')
  if (!access.ok) return access.response
  const { db, person } = access
  if (!person.roles) return fail(ONLY_SUPER, 409)
  const body = await request.json().catch(() => null)
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/
  if (!isId(body?.employee_id) || !isDay(body?.day)) return fail('Please choose the day.')
  if (!clock.test(body.check_in) || (body.check_out && !clock.test(body.check_out))) return fail('Please write the times.')
  if (body.day > nepalDay()) return fail('This day is in the future.')
  const check_in = nepalTime(body.day, body.check_in), check_out = body.check_out ? nepalTime(body.day, body.check_out) : null
  if (Date.parse(check_out || check_in) > Date.now()) return fail('This time is in the future.')
  if (check_out && check_out <= check_in) return fail('Check-out must be later than check-in.')
  try {
    const { data: employee, error: readError } = await db.from('employees').select('joined_on').eq('id', body.employee_id).maybeSingle()
    if (readError) throw readError
    if (!employee) return fail('This person was not found.', 404)
    if (body.day < employee.joined_on) return fail('This is before the first working day.')
    const name = personName(person)
    const { error } = await db.from('staff_attendance').upsert({ employee_id: body.employee_id, work_date: body.day, check_in, check_out, status: 'approved', decided_by: name, note: `Times written by ${name}`.slice(0, 200), updated_at: new Date().toISOString() }, { onConflict: 'employee_id,work_date' })
    if (error) throw error
    after(() => settleDays(db).catch((problem) => console.error('Collected days were not counted', problem?.code || 'unknown error')))
    return reply({ success: true })
  } catch (error) { return broken('attendance not corrected', error) }
}
