import { allow, broken, cleanOldRecords, ensureSchedules, isAtShop, mayDecide, personName, readAttendance, readCollected, readEmployees, readHolidays, readLeave, readSchedules, readSettings, reply } from '@/lib/staff'
import { nepaliLabel, recentPeriods, staffMonths } from '@/lib/staff-months'
import { isWeekDue, addDays, nepalDay, shiftFinder, shiftMinutes, summarise, weekOf, type Attendance } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

/** Everything on a person's own staff page. Nobody can ask for another person here. */
export async function GET(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person, db } = access
  const me = person.employee
  try {
    await cleanOldRecords(db)
    await ensureSchedules(db).catch((error) => console.error('Schedule was not made', (error as { code?: string })?.code || 'unknown error'))
    const today = nepalDay()
    let waiting = 0
    if (person.approver) {
      const [staff, leaves, checks] = await Promise.all([
        readEmployees(db),
        db.from('staff_leave').select('employee_id').eq('status', 'waiting').limit(500),
        db.from('staff_attendance').select('employee_id').eq('status', 'waiting').limit(500),
      ])
      if (leaves.error || checks.error) throw leaves.error || checks.error
      const byId = new Map(staff.map((row) => [row.id, row]))
      waiting = [...leaves.data, ...checks.data].filter((row) => { const subject = byId.get(String(row.employee_id)); return subject && mayDecide(person, subject) }).length
    }
    const base = {
      person: { name: personName(person), email: person.user.email || '', admin: person.admin, superAdmin: person.superAdmin, approver: person.approver, planner: person.planner },
      today, todayNepali: nepaliLabel(today), waiting, employee: me,
    }
    if (!me) return reply(base)

    const settings = await readSettings(db)
    const months = staffMonths(today), periods = recentPeriods(today, 2), nextWeek = addDays(weekOf(today), 7)
    const wanted = new URL(request.url).searchParams.get('month')
    const period = periods.find((item) => item.key === wanted) || periods[0]
    const [attendance, leaves, holidays, schedules, todayRow, collected] = await Promise.all([
      readAttendance(db, period.start, period.end, me.id),
      readLeave(db, months.start, months.end, me.id),
      readHolidays(db, months.start, months.end),
      readSchedules(db, months.start, months.end),
      db.from('staff_attendance').select('*').eq('employee_id', me.id).eq('work_date', today).maybeSingle(),
      readCollected(db, me.id),
    ])
    if (todayRow.error) throw todayRow.error
    const shiftOf = shiftFinder(me, schedules)
    return reply({
      ...base,
      hoursPerDay: shiftMinutes(shiftOf(today), settings.hours_per_day) / 60, months,
      atShop: isAtShop(request, settings), shopReady: settings.shop_networks.length > 0,
      now: (todayRow.data as Attendance | null) || null, shift: shiftOf(today), tomorrow: shiftOf(addDays(today, 1)),
      nextWeek: { week: nextWeek, ready: schedules.some((schedule) => schedule.week_start === nextWeek), wishesOpen: !me.part_time && !isWeekDue(nextWeek) && !schedules.some((schedule) => schedule.week_start === nextWeek) },
      periods, period: period.key, attendance: attendance.map((row) => ({ ...row, nepali: nepaliLabel(row.work_date), shift: shiftOf(row.work_date) })),
      summary: summarise({ employee: me, start: period.start, end: period.end < today ? period.end : today, today, hoursPerDay: settings.hours_per_day, attendance, leaves, holidays: new Set(holidays.map((holiday) => holiday.day)), shiftOf }),
      holidays: holidays.filter((holiday) => holiday.day >= today).slice(0, 8),
      collected: collected(me.id),
      leave: {
        requests: leaves.map((leave) => ({ ...leave, nepali: `${nepaliLabel(leave.start_date)}${leave.end_date === leave.start_date ? '' : ` to ${nepaliLabel(leave.end_date)}`}` })),
      },
    })
  } catch (error) { return broken('own page not read', error) }
}
