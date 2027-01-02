import type { User } from '@supabase/supabase-js'
import { adminEmails, canChooseAdmins, getSignedIn, isAdminUser, isStaffUser, isSuperAdmin, superAdminEmails } from '@/lib/admin-auth'
import { safeHtml, sendMail, toTeam } from '@/lib/mail'
import { everyone } from '@/lib/people'
import { deleteFile, saveFile } from '@/lib/photo-store'
import { visitorKey } from '@/lib/rate-limit'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { siteConfig } from '@/lib/site-config'
import { removePhonesOf, SUPER_ADMIN } from '@/lib/push'
import { createAdminClient } from '@/lib/supabase/server'
import { popUp } from '@/lib/team-alerts'
import { staffMonths } from '@/lib/staff-months'
import { coveringHead, coverLeave, daysInWords, joinPlan, makePlan, shiftProblems, weekEnd, wishClashes, type Clash, type Gap, type Near, type ShiftChange } from '@/lib/staff-schedule'
import { addDays, ALL_HOURS, HALVES, isHours, isScheduleMailed, isWeekDue, LEVELS, minutesWorked, nepalDay, nepalTime, partHours, shiftName, shiftWords, type Plan, type Shift, showDates, showDay, showDays, weekDays, weekdayOf, weekOf, type Attendance, type Employee, type Holiday, type Leave, type Schedule, type StaffSettings, type Wish } from '@/lib/staff-types'

// The server side of the staff portal. Every address under /api/staff and /api/admin/staff starts here:
// first who is signed in, then what this person may see or change.

export const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
export const fail = (error: string, status = 400) => reply({ error }, status)
export const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value)

export function broken(what: string, error: unknown) {
  const code = (error as { code?: string } | null)?.code
  console.error(`Staff portal: ${what}`, code || (error instanceof Error ? error.message : 'unknown error'))
  if (code === '42P01' || code === 'PGRST205') return fail('The staff tables are not in the database yet. Run supabase/migrations/20261228000000_staff.sql in Supabase.', 503)
  return fail('This did not work. Please try again.', 503)
}

/**
 * roles: the super admin. Only they add, change and remove staff, switch roles, answer leave and check-ins (with the heads), write times, and change
 * the shop Wi-Fi, the hours and the holidays. The normal admin login stays open on the shop computer, where everybody can use it, so in the staff
 * section it changes only the schedule, from today on, and the wishes.
 */
export type Person = { user: User; admin: boolean; superAdmin: boolean; roles: boolean; employee: Employee | null; approver: boolean; planner: boolean }
type Allowed = { ok: true; person: Person; db: ReturnType<typeof createAdminClient> } | { ok: false; response: Response }

const numbers = (row: Record<string, unknown>) => ({ ...row, annual_leave: Number(row.annual_leave), sick_leave: Number(row.sick_leave) }) as Employee

/** need: "any" is every employee and admin, "employee" has an active staff record, "approver" is a head or an admin, "planner" is a senior, a head or an admin: they see all wishes and can enter them for others (mayWish). Only an approver changes a schedule. */
export async function allow(request: Request, need: 'any' | 'employee' | 'planner' | 'approver' | 'admin'): Promise<Allowed> {
  const no = (error: string, status: number): Allowed => ({ ok: false, response: fail(error, status) })
  if (!['GET', 'HEAD'].includes(request.method) && !isTrustedMutationOrigin(request)) return no('Untrusted request origin', 403)
  const user = await getSignedIn()
  if (!user) return no('Please sign in again.', 401)
  const admin = isAdminUser(user), superAdmin = isSuperAdmin(user)
  if ((need === 'admin' && !admin) || (!admin && !isStaffUser(user))) return no('You cannot open this.', 403)
  const db = createAdminClient()
  // The table decides, not the login: a person who left loses access at once.
  // Admins do not check in, so they have no staff record.
  const { data, error } = admin ? { data: null, error: null } : await db.from('employees').select('*').eq('user_id', user.id).eq('is_active', true).maybeSingle()
  if (error) return { ok: false, response: broken('employee not read', error) }
  const employee = data ? numbers(data) : null
  const approver = admin || employee?.level === 'head'
  if (!employee && (need === 'employee' || !admin)) return no('You are not on the staff list.', 403)
  const planner = approver || employee?.level === 'senior'
  if (need === 'planner' && !planner) return no('Only a senior, a head or an admin can do this.', 403)
  if (need === 'approver' && !approver) return no('Only a head or an admin can do this.', 403)
  return { ok: true, person: { user, admin, superAdmin, roles: canChooseAdmins(user), employee, approver, planner }, db }
}

type Db = ReturnType<typeof createAdminClient>

export async function readSettings(db: Db): Promise<StaffSettings> {
  const { data, error } = await db.from('staff_settings').select('*').eq('id', 1).maybeSingle()
  if (error) throw error
  return {
    hours_per_day: Number(data?.hours_per_day ?? 8), annual_leave: Number(data?.annual_leave ?? 18), sick_leave: Number(data?.sick_leave ?? 12),
    shop_networks: Array.isArray(data?.shop_networks) ? data.shop_networks : [],
  }
}

/** Supabase answers with at most 1000 rows at once, so longer lists are read in parts. */
async function all<T>(part: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>) {
  const rows: T[] = []
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await part(from, from + 999)
    if (error) throw error
    rows.push(...((data || []) as T[]))
    if ((data || []).length < 1000) break
  }
  return rows
}

export async function readEmployees(db: Db, onlyActive = false) {
  const rows = await all<Record<string, unknown>>((from, to) => { const query = db.from('employees').select('*'); return (onlyActive ? query.eq('is_active', true) : query).order('full_name').order('id').range(from, to) })
  return rows.map(numbers)
}
export const readHolidays = (db: Db, start: string, end: string) => all<Holiday>((from, to) => db.from('staff_holidays').select('*').gte('day', start).lte('day', end).order('day').range(from, to))
export const readAttendance = (db: Db, start: string, end: string, employeeId?: string) => all<Attendance>((from, to) => {
  const query = db.from('staff_attendance').select('*').gte('work_date', start).lte('work_date', end)
  return (employeeId ? query.eq('employee_id', employeeId) : query).order('work_date', { ascending: false }).order('id').range(from, to)
})
/** Every request that touches these days. */
export const readLeave = async (db: Db, start: string, end: string, employeeId?: string) => (await all<Leave>((from, to) => {
  const query = db.from('staff_leave').select('*').lte('start_date', end).gte('end_date', start)
  return (employeeId ? query.eq('employee_id', employeeId) : query).order('start_date', { ascending: false }).order('id').range(from, to)
})).map((row) => ({ ...row, days: Number(row.days) }))

/** The internet address of the visitor. On Vercel this header is written by Vercel, so a phone cannot fake it. */
export const internetAddress = (request: Request) => visitorKey(request.headers)
export const isAtShop = (request: Request, settings: StaffSettings) => settings.shop_networks.some((network) => network.address === internetAddress(request))

export const ONLY_SUPER = 'Only the super admin can change this. The admin login can change the schedule and the wishes.'

/** Who may decide about this person's leave and check-ins: the super admin, and a head for everybody who is not a head. */
export function mayDecide(person: Person, subject: Pick<Employee, 'id' | 'level'>) {
  if (person.roles) return true
  return person.employee?.level === 'head' && person.employee.id !== subject.id && subject.level !== 'head'
}

/** Whose wishes this person may write: an admin everybody's, a head and a senior their own and those of the levels below, everybody else their own. */
export function mayWish(person: Person, subject: Pick<Employee, 'id' | 'level'>) {
  if (person.admin || person.employee?.id === subject.id) return true
  const order = Object.keys(LEVELS)
  return !!person.employee && person.planner && order.indexOf(person.employee.level) < order.indexOf(subject.level)
}

/**
 * Who gets an email when somebody asks for leave:
 *   associate -> seniors, heads, admins and super admins
 *   senior    -> heads, admins and super admins
 *   head      -> admins and super admins
 * It is one email. "To" is who answers it: the heads, or the super admin if a head asks or there is no head. All others are in CC.
 */
export async function mailLeaveRequest(db: Db, employee: Employee, leave: Leave) {
  const [staff, admins] = await Promise.all([readEmployees(db, true), allAdminEmails()])
  const others = (level: Employee['level']) => staff.filter((other) => other.level === level && other.id !== employee.id).map((other) => other.email.toLowerCase())
  const heads = employee.level === 'head' ? [] : others('head'), supers = superAdminEmails()
  const to = heads.length ? heads : supers.length ? supers : admins
  const cc = [...new Set([...(employee.level === 'associate' ? others('senior') : []), ...admins])].filter((email) => !to.includes(email))
  const lines = [
    `${employee.full_name}${employee.job_title ? ` (${employee.job_title})` : ''} is asking for leave.`, '',
    `When: ${showDates(leave.start_date, leave.end_date)}${leave.half ? `, ${HALVES[leave.half].toLowerCase()}` : ''}`, `Days: ${showDays(leave.days)}${leave.kind === 'collected' ? ', from the collected days off' : ''}`, `Reason: ${leave.reason}`, '',
  ]
  const subject = `Leave request: ${employee.full_name}, ${showDates(leave.start_date, leave.end_date)}`
  const deciders = heads.length ? staff.filter((other) => other.level === 'head' && other.id !== employee.id).map((other) => other.id) : []
  await popUp([...deciders, SUPER_ADMIN], { title: `${employee.full_name} asks for leave`, body: showDates(leave.start_date, leave.end_date), url: '/staff/approvals', tag: `leave-${leave.id}` })
  return sendMail({ to, cc, subject, text: [...lines, heads.length ? 'A head or the super admin can approve or reject it here:' : 'The super admin can approve or reject it here:', `${siteConfig.url}/staff/approvals`].join('\n') })
}

/** The admins from the Vercel settings and the ones chosen on the website. */
async function allAdminEmails() {
  const chosen = await everyone().then(({ users }) => users.filter(isAdminUser).map((user) => (user.email || '').toLowerCase())).catch(() => [])
  return [...new Set([...adminEmails(), ...chosen])].filter(Boolean)
}

export async function mailLeaveDecision(employee: Pick<Employee, 'full_name' | 'email'>, leave: Leave, by: string) {
  const answer = leave.status === 'approved' ? 'approved' : 'not approved'
  await popUp([leave.employee_id], { title: `Your leave is ${answer}`, body: showDates(leave.start_date, leave.end_date), url: '/staff/leave', tag: `leave-${leave.id}` })
  return sendMail({
    to: [employee.email], subject: `Your leave is ${answer}: ${showDates(leave.start_date, leave.end_date)}`,
    text: [`Hello ${employee.full_name},`, '', `Your leave for ${showDates(leave.start_date, leave.end_date)} (${showDays(leave.days)}) is ${answer} by ${by}.`, ...(leave.decision_note ? ['', `Note: ${leave.decision_note}`] : []), '', `${siteConfig.url}/staff/leave`].join('\n'),
  })
}

export const personName = (person: Person) => person.employee?.full_name || (typeof person.user.user_metadata?.full_name === 'string' && person.user.user_metadata.full_name.slice(0, 80)) || person.user.email || 'Admin'

const asPlanned = (row: unknown) => row as Schedule
export async function readSchedules(db: Db, start: string, end: string) {
  const { data, error } = await db.from('staff_schedules').select('*').gte('week_start', weekOf(start)).lte('week_start', end).limit(200)
  if (error) throw error
  return (data || []).map(asPlanned)
}
export async function readWishes(db: Db, week: string) {
  const { data, error } = await db.from('staff_wishes').select('*').eq('week_start', week).order('created_at').limit(500)
  if (error) throw error
  return (data || []) as Wish[]
}

/** Everybody who shares the shifts of a week. Part-time employees have their own hours instead (partOf). */
export const teamOf = (staff: Employee[], week: string) => staff.filter((row) => row.is_active && !row.part_time && row.joined_on <= weekEnd(week))

export const partOf = (staff: Employee[], week: string) => staff.filter((row) => row.is_active && row.part_time && row.joined_on <= weekEnd(week))

/** The day before and the day after a week, so that nobody gets two free days in a row. */
export async function readNear(db: Db, staff: Employee[], week: string): Promise<Near> {
  const before = addDays(week, -1), after = addDays(week, 7)
  const [schedules, holidays] = await Promise.all([readSchedules(db, before, after), readHolidays(db, before, after)])
  const off = (start: string, index: number) => { const plan = schedules.find((schedule) => schedule.week_start === start)?.plan; return staff.filter((row) => plan?.[row.id]?.[index] === 'off' && row.joined_on <= addDays(start, index)).map((row) => row.id) }
  return { before: off(addDays(week, -7), 6), after: off(after, 0), holidays: holidays.map((holiday) => holiday.day) }
}
/** Leave that touches the week or the day before or after it. */
export const readLeaveAround = (db: Db, week: string) => readLeave(db, addDays(week, -1), addDays(week, 7))

let cleanedOn = ''
/** Only last month, this month and next month are kept. Runs once a day, when somebody opens the staff page. */
export async function cleanOldRecords(db: Db) {
  const today = nepalDay()
  if (cleanedOn === today) return
  cleanedOn = today
  // First the collected days, because they are counted from the weeks that are deleted later.
  try { await settleDays(db) } catch (error) { cleanedOn = ''; console.error('Collected days were not counted', (error as { code?: string })?.code || 'unknown error'); return }
  const { error } = await db.rpc('staff_clean_old', { p_before: staffMonths(today).start })
  if (error) { cleanedOn = ''; console.error('Old staff records were not deleted', error.code) }
}

type SavedRow = { employee_id: string; source: string; days: number }
const readSaved = async (db: Db, employeeId?: string) => (await all<SavedRow>((from, to) => { const query = db.from('staff_saved_days').select('employee_id, source, days'); return (employeeId ? query.eq('employee_id', employeeId) : query).order('employee_id').order('source').range(from, to) })).map((row) => ({ ...row, days: Number(row.days) }))

/**
 * Counts the weekly days off that somebody worked, for every week that is over and still in the database:
 *   - the schedule had no day off for them, and they were there on every day (approved leave and public holidays are fine), or
 *   - they had a day off and still worked at least half a day on it.
 * One week gives one day. A check-in that is approved or corrected later is counted the next time.
 */
export async function settleDays(db: Db) {
  const today = nepalDay(), from = staffMonths(today).start
  const [staff, schedules, saved, settings] = await Promise.all([readEmployees(db, true), readSchedules(db, from, addDays(today, -7)), readSaved(db), readSettings(db)])
  const weeks = schedules.filter((schedule) => schedule.week_start >= from && weekEnd(schedule.week_start) < today)
  if (!weeks.length) return
  const [attendance, leaves, holidays] = await Promise.all([readAttendance(db, from, today), readLeave(db, from, today), readHolidays(db, from, today)])
  for (const { week_start: week, plan } of weeks) {
    for (const member of staff) {
      const row = plan[member.id], had = saved.some((one) => one.employee_id === member.id && one.source === `week:${week}`)
      const checks = attendance.filter((one) => one.employee_id === member.id && one.status === 'approved' && one.work_date >= week && one.work_date <= weekEnd(week))
      const rest = row?.flatMap((shift, index) => (shift === 'off' ? [addDays(week, index)] : [])) || []
      const isHere = (day: string) => checks.some((one) => one.work_date === day) || holidays.some((one) => one.day === day)
        || leaves.some((leave) => leave.employee_id === member.id && leave.status === 'approved' && !leave.half && leave.start_date <= day && leave.end_date >= day)
      const right = !!row && !row.some(isHours) && !member.part_time && member.weekly_rest !== false && member.joined_on <= week && member.tracked_from <= week && (member.level === 'head' || member.weekly_off !== null)
      const earned = right && checks.length > 0 && (rest.length === 0 ? weekDays(week).every(isHere)
        : rest.length === 1 && checks.some((one) => one.work_date === rest[0] && minutesWorked(one) >= settings.hours_per_day * 30))
      // Somebody part-time now keeps what they collected before.
      if (earned === had || (had && member.part_time)) continue
      const table = db.from('staff_saved_days'), source = `week:${week}`
      const { error } = earned ? await table.upsert({ employee_id: member.id, source, days: 1 }) : await table.delete().eq('employee_id', member.id).eq('source', source)
      if (error) throw error
    }
  }
}

export type Collected = { saved: number; used: number; waiting: number; left: number; hand: number }
/** The collected days of everybody, or of one person. "left" is what they can still ask for: requests without an answer are already taken away. */
export async function readCollected(db: Db, employeeId?: string): Promise<(id: string) => Collected> {
  const open = db.from('staff_leave').select('employee_id, days').eq('kind', 'collected').eq('status', 'waiting')
  const [rows, { data, error }] = await Promise.all([readSaved(db, employeeId), (employeeId ? open.eq('employee_id', employeeId) : open).limit(500)])
  if (error) throw error
  return (id) => {
    const sum = (list: number[]) => list.reduce((total, days) => total + days, 0), own = rows.filter((row) => row.employee_id === id)
    const used = -sum(own.filter((row) => row.source.startsWith('leave:')).map((row) => row.days)), saved = sum(own.filter((row) => !row.source.startsWith('leave:')).map((row) => row.days))
    const waiting = sum(((data || []) as { employee_id: string; days: number }[]).filter((row) => row.employee_id === id).map((row) => Number(row.days)))
    return { saved, used, waiting, left: saved - used - waiting, hand: own.find((row) => row.source === 'hand')?.days || 0 }
  }
}

/** Writes down that collected days are used, or gives them back after a cancelled leave. */
export async function useCollected(db: Db, leave: Pick<Leave, 'id' | 'employee_id' | 'days' | 'kind'>, used: boolean) {
  if (leave.kind !== 'collected') return
  const table = db.from('staff_saved_days'), source = `leave:${leave.id}`
  const { error } = used ? await table.upsert({ employee_id: leave.employee_id, source, days: -Number(leave.days) }) : await table.delete().eq('employee_id', leave.employee_id).eq('source', source)
  if (error) throw error
}

/** What the super admin counts by hand, for example days from before the website did it. */
export async function writeCollected(db: Db, id: string, days: number) {
  const table = db.from('staff_saved_days')
  const { error } = days ? await table.upsert({ employee_id: id, source: 'hand', days }) : await table.delete().eq('employee_id', id).eq('source', 'hand')
  if (error) throw error
}

/** Makes a schedule that nobody made in time, and adds new people to the schedules that are already made. The timer (app/api/timer) starts this, or the first person who opens the staff page before that. */
export async function ensureSchedules(db: Db) {
  const today = nepalDay(), week = weekOf(today), staff = await readEmployees(db, true)
  if (!staff.length) return
  const made = await readSchedules(db, week, addDays(week, 70))
  for (const schedule of made) await addNewPeople(db, staff, schedule, today)
  for (const start of [week, addDays(week, 7)]) {
    const team = teamOf(staff, start)
    if (!isWeekDue(start) || !(team.length + partOf(staff, start).length) || made.some((schedule) => schedule.week_start === start)) continue
    const plan = makePlan({ week: start, team, wishes: await readWishes(db, start), leaves: await readLeaveAround(db, start), near: await readNear(db, staff, start) })
    for (const member of partOf(staff, start)) plan[member.id] = partRow(member, start, start)
    const { error: saveError } = await db.from('staff_schedules').insert({ week_start: start, plan, automatic: true, made_by: 'Website' })
    if (saveError?.code === '23505') continue // somebody else was faster
    if (saveError) throw saveError
  }
}

/**
 * Deletes an employee forever: their row in every schedule, check-ins, leave, wishes and staff details. Nobody else's days change.
 * The access closes first, and the staff record goes last, so after a problem in the middle the same button finishes the work.
 * Their login stays a customer login, because orders can belong to it.
 */
export async function deleteEmployee(db: Db, id: string) {
  const done = async (work: PromiseLike<{ error: unknown }>) => { const { error } = await work; if (error) throw error }
  await done(db.from('employees').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', id))
  await changeRows(db, id, () => null)
  for (const table of ['staff_attendance', 'staff_leave', 'staff_wishes', 'staff_saved_days']) await done(db.from(table).delete().eq('employee_id', id))
  await removePhonesOf(id)
  await done(db.from('employees').delete().eq('id', id))
}

/** Changes one person's row in every schedule that has one. null takes the row away. Nobody else's days change. */
async function changeRows(db: Db, id: string, change: (week: string, row: Shift[]) => Shift[] | null) {
  const { data: weeks, error } = await db.from('staff_schedules').select('week_start').limit(500)
  if (error) throw error
  for (const { week_start: week } of (weeks || []) as { week_start: string }[]) {
    for (let attempt = 0; ; attempt++) {
      // Read again each time, so a schedule that somebody saves at this moment is never overwritten.
      const [schedule] = await readSchedules(db, week, week)
      const old = schedule?.plan[id], row = old && change(week, old)
      if (!old || JSON.stringify(row) === JSON.stringify(old)) break
      const plan = { ...schedule.plan }
      if (row) plan[id] = row
      else delete plan[id]
      const table = db.from('staff_schedules')
      const save = Object.keys(plan).length ? table.update({ plan, updated_at: new Date().toISOString() }) : table.delete()
      const { data, error: saveError } = await save.eq('week_start', week).eq('updated_at', schedule.updated_at).select('week_start')
      if (saveError) throw saveError
      if (data?.length) break
      if (attempt >= 3) throw new Error('schedule is being changed')
    }
  }
}

/** The week of somebody part-time. Days before they start, and days that are over, stay free. */
const partRow = (member: Employee, week: string, today: string): Shift[] => weekDays(week).map((day) => (day < member.joined_on || day < today ? 'off' : partHours(member, weekdayOf(day))))

/** Somebody works part-time now, or has other hours: from tomorrow the schedules show these. Days that a head or an admin changed by hand keep their hours. Part-time people send no wishes. */
export async function changePartTime(db: Db, member: Employee, old: { part_time: boolean; part_hours: string }) {
  const today = nepalDay()
  await changeRows(db, member.id, (week, row) => row.map((shift, index) => {
    const day = addDays(week, index)
    return day > today && day >= member.joined_on && (!old.part_time || shift === partHours(old, index)) ? partHours(member, index) : shift
  }))
  const { error } = await db.from('staff_wishes').delete().eq('employee_id', member.id).gt('week_start', weekOf(today))
  if (error) throw error
}

/** Says welcome to a new employee and shows where to sign in. There is no password: they use Google with this email address. */
export function mailWelcome({ email, full_name, joined_on, part_time }: Pick<Employee, 'email' | 'full_name' | 'joined_on' | 'part_time'>) {
  return sendMail({
    to: [email], subject: 'Welcome to the MedGlow Pharmacy team',
    text: [`Namaste ${full_name},`, '', `Welcome to MedGlow Pharmacy! Your first working day is ${showDay(joined_on)}.`, '',
      'Sign in to your staff page here:', `${siteConfig.url}/auth/login?next=/staff`, '',
      `Google asks which account you want to use. Choose this one: ${email}. You do not need a password from us.`, '',
      'On your staff page you can:', '  check in and check out at the shop', '  see your work schedule', ...(part_time ? [] : ['  send your wish for the next week, by Friday 8 pm']), '  ask for leave', ...(part_time ? ['  add product photos and correct product details, under Website, Products'] : []), '',
      'Open the link once on your phone, so that you are ready on your first day.', '', 'MedGlow Pharmacy', siteConfig.url].join('\n'),
  }).catch(() => false)
}

/** Somebody new came after the schedule was made: only their row is added, nobody else's days change. No email: they got the welcome email, and the Saturday email shows their days. */
async function addNewPeople(db: Db, staff: Employee[], schedule: Schedule, today: string) {
  const week = schedule.week_start, team = teamOf(staff, week), coming = (row: Shift[]) => row.filter((_, index) => addDays(week, index) > today)
  // Also somebody who worked part-time until now: they get shifts instead of their own hours.
  const fresh = team.filter((member) => !schedule.plan[member.id] || coming(schedule.plan[member.id]).some(isHours))
  const part = partOf(staff, week).filter((member) => !schedule.plan[member.id])
  if (!fresh.length && !part.length) return
  const [leaves, near] = await Promise.all([readLeaveAround(db, week), readNear(db, staff, week)]), plan = { ...schedule.plan }
  // People on probation last, so that they can join the other new ones.
  for (const member of [...fresh].sort((a, b) => Number(a.on_probation) - Number(b.on_probation))) {
    const row = joinPlan({ week, today, plan, team, leaves, member, near }), old = schedule.plan[member.id]
    plan[member.id] = old ? row.map((shift, index) => (addDays(week, index) > today ? shift : old[index])) : row
  }
  for (const member of part) plan[member.id] = partRow(member, week, today)
  // If somebody saves this schedule at the same moment, nothing changes here and the next visit adds them.
  const { error } = await db.from('staff_schedules').update({ plan, updated_at: new Date().toISOString() }).eq('week_start', week).eq('updated_at', schedule.updated_at)
  if (error) throw error
}

const shiftText = (shift: Shift) => (shift === 'off' ? 'day off' : isHours(shift) ? shiftName(shift) : `${shiftName(shift).toLowerCase()} (${shiftWords(shift).split(', ')[1]})`)

/** Leave was approved: schedules that are already made get somebody else for the shifts that would be empty. Schedules made later count the leave by themselves. */
export async function coverApprovedLeave(db: Db, leave: Leave) {
  const today = nepalDay(), changes: ShiftChange[] = [], gaps: Gap[] = []
  if (leave.half || leave.end_date < today) return { changed: [], empty: [], mailed: undefined }
  const staff = await readEmployees(db, true), from = leave.start_date > today ? leave.start_date : today
  for (const { week_start: week } of await readSchedules(db, from, leave.end_date)) {
    for (let attempt = 0; ; attempt++) {
      // Read again each time, so a schedule that somebody saves at this moment is never overwritten.
      const [[schedule], wishes, leaves, near] = await Promise.all([readSchedules(db, week, week), readWishes(db, week), readLeaveAround(db, week), readNear(db, staff, week)])
      if (!schedule) break
      const result = coverLeave({ week, today, plan: schedule.plan, team: teamOf(staff, week), wishes, leaves, leave, near })
      if (result.changes.length) {
        const { data, error } = await db.from('staff_schedules').update({ plan: result.plan, updated_at: new Date().toISOString() }).eq('week_start', week).eq('updated_at', schedule.updated_at).select('week_start')
        if (error) throw error
        if (!data?.length) { if (attempt < 3) continue; throw new Error('schedule is being changed') }
      }
      changes.push(...result.changes); gaps.push(...result.gaps)
      break
    }
  }
  const nameOf = (id: string) => staff.find((row) => row.id === id)?.full_name || ''
  const lineOf = (change: ShiftChange) => `${showDay(change.day)}: ${shiftText(change.to)} instead of ${shiftText(change.from)}`
  const empty = gaps.map((gap) => `${showDay(gap.day)}, ${shiftText(gap.shift)}`)
  // Days in a week that goes out next Saturday are in that email already.
  const news = changes.filter((change) => isScheduleMailed(weekOf(change.day))), moved = staff.filter((row) => news.some((change) => change.id === row.id))
  const mailed = moved.length ? await sendMail({
    ...toTeam(staff.filter((row) => row.level === 'head' || moved.includes(row))), subject: `Your work schedule changed: ${showDates(leave.start_date, leave.end_date)}`,
    text: [`${nameOf(leave.employee_id)} is on leave, so some days changed. All other days stay the same.`, '', ...moved.flatMap((row) => [row.full_name, ...news.filter((change) => change.id === row.id).map((change) => `  ${lineOf(change)}`), '']), `${siteConfig.url}/staff/schedule`].join('\n'),
  }).catch(() => false) : undefined
  if (moved.length) await popUp(staff.filter((row) => row.level === 'head' || moved.includes(row)).map((row) => row.id), { title: 'The work schedule changed', body: `${showDates(leave.start_date, leave.end_date)}. Tap to see your days.`, url: '/staff/schedule', tag: `changed-${leave.id}` })
  return { changed: changes.map((change) => `${nameOf(change.id)}, ${lineOf(change)}`), empty, mailed }
}

/** One line for the emails while the team is small. */
const headLine = (team: Employee[]) => { const head = coveringHead(team); return head && team.length > 1 ? [`${head.full_name} is at the shop from 7 am to 8 pm, because the team is still small.`, ''] : [] }

/** The schedule as an email: a table with a row for each person and a column for each day, and the same as text for mail programs that show no tables. */
function scheduleMail(team: Employee[], week: string, plan: Schedule['plan'], leaves: Leave[], open: string[], news?: { intro: string; changed: (id: string, index: number) => boolean }) {
  // Always the same order: the head, seniors, associates, and by name.
  const order = Object.keys(LEVELS), people = [...team].sort((a, b) => Number(a.part_time) - Number(b.part_time) || order.indexOf(a.level) - order.indexOf(b.level) || a.full_name.localeCompare(b.full_name))
  const days = weekDays(week).map((day) => ({ day, name: showDay(day).replace(/ \d{4}$/, '') }))
  const shiftOn = (member: Employee, day: string, index: number) => {
    const shift = plan[member.id]?.[index], leave = leaves.find((item) => item.employee_id === member.id && item.status === 'approved' && item.start_date <= day && item.end_date >= day)
    if (day < member.joined_on) return { words: 'Not started', color: '#f1f3f6' }
    if (!shift || shift === 'off') return { words: 'Day off', color: '#f1f3f6' }
    if (leave && !leave.half) return { words: 'Leave', color: '#fbe9e7' }
    return { words: `${shiftName(shift)}${leave?.half ? ` (leave: ${HALVES[leave.half].toLowerCase()})` : ''}`, color: shift === 'morning' ? '#fff8e6' : shift === 'day' ? '#e6f6f4' : shift === 'evening' ? '#eaf1fa' : '#eef7ea' }
  }
  const link = `${siteConfig.url}/staff/schedule?week=${week}`, hours = ALL_HOURS, notes = headLine(team.filter((member) => !member.part_time)).filter(Boolean)
  const isNew = (member: Employee, index: number) => !!news?.changed(member.id, index)
  const intro = news?.intro || `Here is the schedule for the coming week, starting tomorrow: ${showDates(week, weekEnd(week))}.`
  const text = ['Hello Team,', '', intro, '', ...people.flatMap((member) => [member.full_name, ...days.map(({ day, name }, index) => `  ${name}: ${shiftOn(member, day, index).words}${isNew(member, index) ? '  <- changed' : ''}`), '']),
    hours, ...notes, '', ...(open.length ? ['Please look at this:', ...open.map((line) => `  ${line}`), ''] : []), 'You can always see the newest schedule here:', link, '', 'Thank you,', 'MedGlow Pharmacy'].join('\n')
  const box = 'padding:9px 6px;border:1px solid #c3cad5;', top = `${box}background:#123a63;color:#ffffff;font-weight:600;`
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.45;color:#1c2733;max-width:760px"><p>Hello Team,</p><p>${intro}</p>`
    + `<table style="border-collapse:collapse;width:100%;font-size:12px;text-align:center"><tr><th style="${top}text-align:left">Name</th>${days.map(({ name }) => `<th style="${top}white-space:nowrap">${name.replace(', ', '<br>')}</th>`).join('')}</tr>`
    + people.map((member) => `<tr><td style="${box}text-align:left;font-weight:600">${safeHtml(member.full_name)}</td>${days.map(({ day }, index) => { const { words, color } = shiftOn(member, day, index); return isNew(member, index) ? `<td style="${box}background:#ffe08a;font-weight:700">${words}<br><span style="font-size:10px">changed</span></td>` : `<td style="${box}background:${color}">${words}</td>` }).join('')}</tr>`).join('')
    + `</table><p>${[hours, ...notes].map(safeHtml).join('<br>')}</p>${open.length ? `<p><b>Please look at this:</b><br>${open.map(safeHtml).join('<br>')}</p>` : ''}<p>You can always see the newest schedule on your <a href="${link}" style="color:#123a63">staff page</a>.</p><p>Thank you,<br>MedGlow Pharmacy</p></div>`
  return { text, html }
}

/**
 * Sends an email once for a week. The events open app/api/timer twice, so a small file remembers what was sent.
 * If the email fails, the file is taken away again and the second event tries once more.
 */
async function sendOnce(name: string, week: string, mail: Parameters<typeof sendMail>[0], phones: string[], message: { title: string; body: string | ((id: string) => string); url: string }) {
  const fileOf = (start: string) => `settings/${name}-sent-${start}.json`
  try { await saveFile(fileOf(week), JSON.stringify({ week, at: new Date().toISOString() }), 'application/json', false) } catch (error) {
    if (/already exists|duplicate/i.test((error as Error).message)) return
    throw error
  }
  if (!(await sendMail(mail).catch(() => false))) { await deleteFile(fileOf(week)); throw new Error(`the ${name} email was not sent`) }
  const { body } = message, shown = { ...message, tag: `${name}-${week}` }
  await (typeof body === 'string' ? popUp(phones, { ...shown, body }) : Promise.all(phones.map((id) => popUp([id], { ...shown, body: body(id) }))))
  await deleteFile(fileOf(addDays(week, -7))).catch(() => undefined)
}

const clashMail = (week: string, clashes: Clash[]) => ({
  to: superAdminEmails(), subject: `Staff wishes clash: ${showDates(week, weekEnd(week))}`,
  text: [`Some wishes for ${showDates(week, weekEnd(week))} cannot all come true:`, '', ...clashes.map((clash) => clash.text), '', 'Please talk with them. Wishes can be changed here until Friday, 12 at night:', `${siteConfig.url}/admin/wishes?week=${week}`, '', 'If nobody changes a wish, the website chooses when it makes the schedule on Saturday.'].join('\n'),
})
const named = (team: Employee[]) => team.map((member) => ({ ...member, name: member.full_name }))

/** Tells the super admin when the wish that was just saved clashes with the wishes of others. A clash that was already there is not sent again. */
export async function mailNewClash(db: Db, week: string, employeeId: string, old: Pick<Wish, 'day_off' | 'shifts'> | null) {
  const [staff, wishes] = await Promise.all([readEmployees(db, true), readWishes(db, week)])
  const team = named(teamOf(staff, week)), now = wishClashes(team, wishes)
  const before = wishClashes(team, wishes.flatMap((wish) => wish.employee_id !== employeeId ? [wish] : old ? [{ ...wish, ...old }] : []))
  const isNew = (clash: Clash) => !before.some((other) => other.key === clash.key && clash.ids.every((id) => other.ids.includes(id)))
  if (now.some(isNew)) await sendMail(clashMail(week, now))
}

/** Friday, 9 pm: to the super admin, if wishes for the next week still clash. Not when the schedule is already published, because then the wishes are closed. */
export async function mailOpenClashes(db: Db, now = Date.now()) {
  const today = nepalDay(now), week = addDays(today, 2)
  if (weekOf(week) !== week || now < Date.parse(nepalTime(today, '20:30'))) return
  if ((await readSchedules(db, week, week)).length) return
  const clashes = wishClashes(named(teamOf(await readEmployees(db, true), week)), await readWishes(db, week))
  if (clashes.length && superAdminEmails().length) await sendOnce('clash', week, clashMail(week, clashes), [SUPER_ADMIN], { title: 'Staff wishes clash', body: `${showDates(week, weekEnd(week))}. Tap to see them.`, url: `/admin/wishes?week=${week}` })
}

/** Every Friday at 8 am all employees are asked for their wishes by 8 pm. Wishes stay open until midnight, so that clashes can still be solved. Nobody is asked when the schedule is already published. */
export async function mailWishReminder(db: Db, now = Date.now()) {
  const today = nepalDay(now), week = addDays(today, 2)
  if (weekOf(week) !== week || now < Date.parse(nepalTime(today, '07:30')) || now > Date.parse(nepalTime(today, '20:00'))) return
  const team = teamOf(await readEmployees(db, true), week)
  if (!team.length || (await readSchedules(db, week, week)).length) return
  await sendOnce('wishes', week, {
    ...toTeam(team), subject: `Please send your wish for next week by 8 pm today: ${showDates(week, weekEnd(week))}`,
    text: ['Good morning,', '', `Do you have a wish for ${showDates(week, weekEnd(week))}? Please send the day off and the shifts you would like by 8 pm today. Talk with your team first, so that not everybody wants the same day.`, '',
      `${siteConfig.url}/staff/wishes`, '', 'If your wish is already there and still right, or any day is fine for you, you do not need to do anything.',
      'The schedule is made from the wishes, and everybody gets it by email tomorrow at 10 am.'].join('\n'),
  }, team.map((member) => member.id), { title: 'Do you have a wish for next week?', body: `${showDates(week, weekEnd(week))}. Please send it by 8 pm today.`, url: '/staff/wishes' })
}

/** Every Saturday at 10 am all employees get the schedule of the next week, also when somebody published it days before. Changes before that send no email; an admin's change after it sends the schedule again (mailChangedSchedule). */
export async function mailSaturdaySchedule(db: Db, now = Date.now()) {
  const today = nepalDay(now), week = addDays(today, 1)
  if (weekOf(week) !== week || now < Date.parse(nepalTime(today, '09:30'))) return
  const [staff, [schedule], leaves] = await Promise.all([readEmployees(db, true), readSchedules(db, week, week), readLeave(db, week, weekEnd(week))])
  const team = teamOf(staff, week).filter((member) => schedule?.plan[member.id]), everybody = [...team, ...partOf(staff, week).filter((member) => schedule?.plan[member.id])]
  if (!schedule || !everybody.length) return
  // Everybody reads this email, so it names empty shifts but never who is on probation. The people who make the schedule see that on its page.
  const open = shiftProblems({ week, plan: schedule.plan, team: named(team), leaves }).filter((line) => !line.includes('on probation'))
  await sendOnce('schedule', week, {
    ...toTeam(everybody), subject: `Work schedule for next week: ${showDates(week, weekEnd(week))}`,
    ...scheduleMail(everybody, week, schedule.plan, leaves, open),
  }, everybody.map((member) => member.id), {
    // Everybody reads their own days at once, without opening the website.
    title: `Your work schedule: ${showDates(week, weekEnd(week))}`,
    body: (id) => daysInWords(everybody.find((member) => member.id === id)!, week, { plan: schedule.plan, leaves, allDay: team.length > 1 ? coveringHead(named(team))?.id : undefined }).join('\n'), url: `/staff/schedule?week=${week}` })
}

/**
 * An admin changed a schedule after everybody had it in their mail: it goes out again, with the changed days marked. Changes of days that are over
 * send nothing. The pop-up shows each person their own changed days. undefined: nothing to send.
 */
export async function mailChangedSchedule(db: Db, week: string, old: Plan, plan: Plan, by: string) {
  const today = nepalDay()
  const changed = (id: string, index: number) => addDays(week, index) >= today && (old[id]?.[index] || 'off') !== plan[id]?.[index]
  const [staff, leaves] = await Promise.all([readEmployees(db, true), readLeave(db, week, weekEnd(week))])
  const team = [...teamOf(staff, week), ...partOf(staff, week)].filter((member) => plan[member.id]), days = weekDays(week)
  if (!team.some((member) => days.some((_, index) => changed(member.id, index)))) return undefined
  const open = shiftProblems({ week, plan, team: named(team.filter((member) => !member.part_time)), leaves }).filter((line) => !line.includes('on probation'))
  const mailed = await sendMail({
    ...toTeam(team), subject: `Changed work schedule: ${showDates(week, weekEnd(week))}`,
    ...scheduleMail(team, week, plan, leaves, open, { intro: `${by} changed the schedule for ${showDates(week, weekEnd(week))}. The changed days are marked. Please use this one from now on.`, changed }),
  }).catch(() => false)
  await Promise.all(team.map((member) => {
    const lines = days.flatMap((day, index) => changed(member.id, index) ? [`${showDay(day).replace(/ \d{4}$/, '')}: ${shiftWords(plan[member.id][index])}`] : [])
    return popUp([member.id], { title: lines.length ? 'Your work days changed' : 'The work schedule changed', body: lines.length ? lines.join('\n') : 'Your own days stay the same.', url: `/staff/schedule?week=${week}`, tag: `schedule-${week}` })
  }))
  return mailed
}
