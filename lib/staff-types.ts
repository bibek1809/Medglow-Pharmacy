// Words, types and date sums of the staff portal. Safe for the browser: no secrets and no database.

export const LEVELS = { head: 'Head', senior: 'Senior', associate: 'Associate' } as const
export const HALVES = { '': 'Full day', first: 'First half', second: 'Second half' } as const
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const
export type Level = keyof typeof LEVELS
/** Paid, sick and unpaid leave are not told apart for now: every request is saved as 'annual'. The kinds come back with the salary. */
export type LeaveKind = 'annual' | 'sick' | 'unpaid'
export type Half = keyof typeof HALVES
export type Decision = 'waiting' | 'approved' | 'rejected'

export type Employee = {
  id: string; user_id: string | null; email: string; full_name: string; phone: string; address: string; emergency_contact: string
  job_title: string; level: Level; joined_on: string; tracked_from: string; weekly_off: number | null; annual_leave: number; sick_leave: number; is_active: boolean
  /** Only associates. Somebody on probation always works with a colleague who is not. */
  on_probation: boolean
  /** Checks in and out, but is not on the weekly schedule and is never absent. */
  part_time: boolean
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
    // Somebody part-time has working days only from the time when they were still on the schedule.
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
      total.overtimeMinutes += Math.max(0, minutes - left * hoursPerDay * 60)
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
  evening: { name: 'Evening', hours: '12 pm to 8 pm', starts: '12:00', letter: 'E' },
} as const
export type WorkShift = keyof typeof SHIFTS
export type Shift = WorkShift | 'off'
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
/** The schedule of a week goes to all employees by email on the Saturday before it, at 10 am. Publishing a schedule sends no email. */
export const isScheduleMailed = (week: string, now = Date.now()) => now >= Date.parse(nepalTime(addDays(week, -1), '10:00'))
/** Minutes after the start of the shift. The first ten are not counted as late. */
export function minutesLate(row: Pick<Attendance, 'check_in' | 'work_date'>, shift: Shift | null) {
  if (!shift || shift === 'off') return 0
  const late = Math.floor((Date.parse(row.check_in) - Date.parse(nepalTime(row.work_date, SHIFTS[shift].starts))) / 60_000)
  return late > 10 ? late : 0
}

/** A person's shift on a day. Without a schedule only the usual day off is known. */
export function shiftFinder(employee: Pick<Employee, 'id' | 'weekly_off' | 'part_time'>, schedules: Pick<Schedule, 'week_start' | 'plan'>[]) {
  const plans = new Map(schedules.map((schedule) => [schedule.week_start, schedule.plan[employee.id]]))
  return (day: string): Shift | null => plans.get(weekOf(day))?.[weekdayOf(day)] ?? (!employee.part_time && weekdayOf(day) === employee.weekly_off ? 'off' : null)
}
