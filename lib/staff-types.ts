// Words, types and date sums of the staff portal. Safe for the browser: no secrets and no database.

export const LEVELS = { head: 'Head', senior: 'Senior', associate: 'Associate' } as const
export const HALVES = { '': 'Full day', first: 'First half', second: 'Second half' } as const
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export type Level = keyof typeof LEVELS
/** Paid, sick and unpaid leave are not told apart for now: every request is saved as 'annual'. The kinds come back with the salary. 'collected' uses weekly days off that the person worked. */
export type LeaveKind = 'annual' | 'sick' | 'unpaid' | 'collected'
export type Half = keyof typeof HALVES
export type Decision = 'waiting' | 'approved' | 'rejected'

export type Employee = {
  id: string; user_id: string | null; email: string; full_name: string; phone: string; address: string; emergency_contact: string
  job_title: string; level: Level; joined_on: string; tracked_from: string; weekly_off: number | null
  /** false: agreed with the super admin that this full-time person works every day of the week. Nothing is collected then. */
  weekly_rest: boolean
  annual_leave: number; sick_leave: number; is_active: boolean
  /** Only associates. Somebody on probation always works with a colleague who is not. */
  on_probation: boolean
  /** Has own hours in the schedule (part_hours: one for each day from Sunday, at most 6 days), and is not counted when the website looks for empty shifts. */
  part_time: boolean
  part_hours: string
}
export type Attendance = {
  id: string; employee_id: string; work_date: string; check_in: string; check_out: string | null
  in_at_shop: boolean; out_at_shop: boolean | null; status: Decision; decided_by: string; note: string
}
export type Leave = {
  id: string; employee_id: string; kind: LeaveKind; half: Half; start_date: string; end_date: string; days: number; reason: string
  status: Decision | 'cancelled'; decided_by: string; decision_note: string; created_at: string
}
export type Holiday = { day: string; name: string }
export type Period = { key: string; name: string; start: string; end: string }

export type StaffSettings = { hours_per_day: number; annual_leave: number; sick_leave: number; shop_networks: { address: string; saved_at: string; saved_by: string }[] }

const DAY = 86_400_000
const NEPAL = 5.75 * 3_600_000

/** The date in Nepal, for example 2026-12-28. */
export const nepalDay = (at: Date | string | number = Date.now()) => new Date(new Date(at).getTime() + NEPAL).toISOString().slice(0, 10)
export const addDays = (day: string, count: number) => new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY).toISOString().slice(0, 10)
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()
export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value
}
export function eachDay(start: string, end: string) {
  const days: string[] = []
  for (let day = start; day <= end && days.length < 800; day = addDays(day, 1)) days.push(day)
  return days
}
export const showDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const showTime = (at: string | null) => at ? new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kathmandu' }) : '–'
export const showDates = (start: string, end: string) => start === end ? showDay(start) : `${showDay(start)} to ${showDay(end)}`
export const showDays = (count: number) => `${Number(count)} day${Number(count) === 1 ? '' : 's'}`
export const showMinutes = (minutes: number) => `${Math.floor(minutes / 60)} h ${Math.round(minutes % 60)} min`
/** A time that was typed for a day in Nepal ("09:30") as an exact moment. */
export const nepalTime = (day: string, time: string) => new Date(`${day}T${time}:00+05:45`).toISOString()
export const timeInput = (at: string | null) => at ? new Date(new Date(at).getTime() + NEPAL).toISOString().slice(11, 16) : ''

export const minutesWorked = (row: Pick<Attendance, 'check_in' | 'check_out'>) => row.check_out ? Math.max(0, Math.round((Date.parse(row.check_out) - Date.parse(row.check_in)) / 60_000)) : 0

/** The working days in a leave: days off and public holidays cost no leave. */
export function leaveDays(start: string, end: string, half: Half, isOff: (day: string) => boolean, holidays: Set<string>) {
  const working = eachDay(start, end).filter((day) => !isOff(day) && !holidays.has(day)).length
  return half ? working * 0.5 : working
}

export type WorkSummary = {
  working: number; present: number; leave: number; absent: number; waiting: number
  notCheckedOut: number; late: number; minutes: number; overtimeMinutes: number
}

/** Counts one person's month. A day that is not over yet is never an absence. */
export function summarise({ employee, start, end, today, hoursPerDay, attendance, leaves, holidays, shiftOf }: {
  employee: Pick<Employee, 'joined_on' | 'tracked_from' | 'part_time'>; shiftOf: (day: string) => Shift | null; start: string; end: string; today: string; hoursPerDay: number
  attendance: Attendance[]; leaves: Leave[]; holidays: Set<string>
}): WorkSummary {
  const total: WorkSummary = { working: 0, present: 0, leave: 0, absent: 0, waiting: 0, notCheckedOut: 0, late: 0, minutes: 0, overtimeMinutes: 0 }
  const byDay = new Map(attendance.map((row) => [row.work_date, row]))
  const approved = leaves.filter((leave) => leave.status === 'approved')
  for (const day of eachDay(start, end)) {
    if (day < employee.joined_on) continue
    const row = byDay.get(day)
    const shift = shiftOf(day)
    // Somebody part-time has working days only in weeks where the schedule has their hours.
    const due = shift !== 'off' && !holidays.has(day) && !(employee.part_time && !shift)
    const works = due || (employee.part_time && !shift && !holidays.has(day))
    let left = works ? 1 : 0
    if (works) {
      if (due) total.working += 1
      for (const leave of approved) {
        if (day < leave.start_date || day > leave.end_date) continue
        const part = Math.min(left, leave.half ? 0.5 : 1)
        left -= part
        total.leave += part
      }
    }
    if (row?.status === 'approved') {
      const minutes = minutesWorked(row)
      total.present += works ? left : 1
      total.minutes += minutes
      total.overtimeMinutes += Math.max(0, minutes - left * shiftMinutes(shift, hoursPerDay))
      if (works && left === 1 && minutesLate(row, shift)) total.late += 1
      if (!row.check_out && day < today) total.notCheckedOut += 1
    } else if (row?.status === 'waiting') total.waiting += 1
    else if (due && left && day < today && day >= employee.tracked_from) total.absent += left
  }
  return total
}

// ---- The weekly schedule ----

export const SHIFTS = {
  morning: { name: 'Morning', hours: '7 am to 3 pm', starts: '07:00', letter: 'M' },
  day: { name: 'Day', hours: '10 am to 6 pm', starts: '10:00', letter: 'D' },
  evening: { name: 'Evening', hours: '12 pm to 8 pm', starts: '12:00', letter: 'E' },
} as const
export type WorkShift = keyof typeof SHIFTS
/** The own hours of somebody part-time, for example 14:00-16:00. */
export type Hours = `${string}-${string}`
export type Shift = WorkShift | 'off' | Hours
/** Everybody can have the day shift off: the shop is open from 7 am to 8 pm with a morning and an evening shift. */
export const NEEDED = ['morning', 'evening'] as const satisfies readonly WorkShift[]
/** Somebody part-time works on at most 6 days. */
export const PART_DAYS = 6
/** What a working day of somebody part-time starts with in the forms. */
export const partUsual = (weekday: number): Hours => weekday === 6 ? '10:00-18:00' : '14:00-16:00'
export const PART_HOURS = WEEKDAYS.map((_, weekday) => weekday ? partUsual(weekday) : 'off').join()
export const isWorkShift = (shift: unknown): shift is WorkShift => typeof shift === 'string' && Object.hasOwn(SHIFTS, shift)
export const isHours = (value: unknown): value is Hours => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(value) && value.slice(0, 5) < value.slice(6)
const clock = (time: string) => { const hour = Number(time.slice(0, 2)), minutes = time.slice(3); return `${hour % 12 || 12}${minutes === '00' ? '' : `:${minutes}`} ${hour < 12 ? 'am' : 'pm'}` }
export const shiftHours = (shift: Shift) => isWorkShift(shift) ? SHIFTS[shift].hours : isHours(shift) ? `${clock(shift.slice(0, 5))} to ${clock(shift.slice(6))}` : ''
/** One or two words for a small box: "Morning", "Day off" or "2 pm to 4 pm". */
export const shiftName = (shift: Shift) => shift === 'off' ? 'Day off' : isWorkShift(shift) ? SHIFTS[shift].name : shiftHours(shift)
/** Name and hours: "Morning, 7 am to 3 pm". */
export const shiftWords = (shift: Shift) => isWorkShift(shift) ? `${SHIFTS[shift].name}, ${SHIFTS[shift].hours}` : shiftName(shift)
export const ALL_HOURS = Object.values(SHIFTS).map((shift) => `${shift.name}: ${shift.hours}`).join('. ') + '.'
/** How long somebody works in a shift. */
export function shiftMinutes(shift: Shift | null, hoursPerDay: number) {
  if (!isHours(shift)) return hoursPerDay * 60
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  return minutes(shift.slice(6)) - minutes(shift.slice(0, 5))
}
/** The hours of somebody part-time on a weekday, 0 = Sunday. */
export const partHours = (employee: Pick<Employee, 'part_hours'>, weekday: number): Shift => { const shift = employee.part_hours.split(',')[weekday]; return isHours(shift) ? shift : 'off' }
/** Seven days from Sunday, each with hours or free, and 1 to 6 working days. */
export const isPartWeek = (value: unknown): value is string => { const week = typeof value === 'string' ? value.split(',') : [], work = week.filter(isHours).length; return week.length === 7 && work >= 1 && work <= PART_DAYS && week.every((shift) => shift === 'off' || isHours(shift)) }
/** "Mon to Fri 2 pm to 4 pm, Sat 10 am to 6 pm, Sun off" */
export function partWords(employee: Pick<Employee, 'part_hours'>) {
  const groups: { shift: Shift; from: number; to: number }[] = []
  WEEKDAYS.forEach((_, index) => { const shift = partHours(employee, index), last = groups.at(-1); if (last?.shift === shift) last.to = index; else groups.push({ shift, from: index, to: index }) })
  const name = (index: number) => WEEKDAYS[index].slice(0, 3)
  return groups.map(({ shift, from, to }) => `${name(from)}${to > from ? `${to - from > 1 ? ' to ' : ' and '}${name(to)}` : ''} ${shift === 'off' ? 'off' : shiftHours(shift)}`).join(', ')
}
export type Plan = Record<string, Shift[]>
export type Schedule = { week_start: string; plan: Plan; automatic: boolean; made_by: string; updated_at: string }
export type Wish = { employee_id: string; week_start: string; day_off: number | null; shifts: string; note: string; written_by: string; created_at: string; updated_at: string }

/** The Sunday that starts the week of a day. */
export const weekOf = (day: string) => addDays(day, -weekdayOf(day))
/** The names of the shop Wi-Fi. Only for people to read: a website cannot see the name, it compares the internet address. */
export const SHOP_WIFI = 'MedGlow, MedGlow Pharmacy or MedGlow Pharmacy 5G'

export const weekDays = (week: string) => Array.from({ length: 7 }, (_, index) => addDays(week, index))
/** Wishes for a week close when the Friday before it ends, or earlier when a head or an admin publishes the schedule. If nobody has made the schedule by then, the website makes it. */
export const wishesCloseAt = (week: string) => nepalTime(addDays(week, -1), '00:00')
export const isWeekDue = (week: string, now = Date.now()) => now >= Date.parse(wishesCloseAt(week))
/** The schedule of a week goes to all employees by email on the Saturday before it, at 10 am. An admin who changes it later sends it again (mailChangedSchedule). */
export const isScheduleMailed = (week: string, now = Date.now()) => now >= Date.parse(nepalTime(addDays(week, -1), '10:00'))
/** Minutes after the start of the shift. The first ten are not counted as late. */
export function minutesLate(row: Pick<Attendance, 'check_in' | 'work_date'>, shift: Shift | null) {
  if (!shift || shift === 'off') return 0
  const late = Math.floor((Date.parse(row.check_in) - Date.parse(nepalTime(row.work_date, isWorkShift(shift) ? SHIFTS[shift].starts : shift.slice(0, 5)))) / 60_000)
  return late > 10 ? late : 0
}

/** A person's shift on a day. Without a schedule only the usual day off is known. */
export function shiftFinder(employee: Pick<Employee, 'id' | 'weekly_off' | 'part_time'>, schedules: Pick<Schedule, 'week_start' | 'plan'>[]) {
  const plans = new Map(schedules.map((schedule) => [schedule.week_start, schedule.plan[employee.id]]))
  return (day: string): Shift | null => plans.get(weekOf(day))?.[weekdayOf(day)] ?? (!employee.part_time && weekdayOf(day) === employee.weekly_off ? 'off' : null)
}
