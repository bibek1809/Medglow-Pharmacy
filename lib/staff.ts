import type { User } from '@supabase/supabase-js'
import { adminEmails, canChooseAdmins, getSignedIn, isAdminUser, isStaffUser, isSuperAdmin, superAdminEmails } from '@/lib/admin-auth'
import { safeHtml, sendMail } from '@/lib/mail'
import { everyone } from '@/lib/people'
import { deleteFile, saveFile } from '@/lib/photo-store'
import { visitorKey } from '@/lib/rate-limit'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { siteConfig } from '@/lib/site-config'
import { createAdminClient } from '@/lib/supabase/server'
import { staffMonths } from '@/lib/staff-months'
import { coveringHead, coverLeave, joinPlan, makePlan, shiftProblems, weekEnd, wishClashes, type Clash, type Gap, type ShiftChange } from '@/lib/staff-schedule'
import { addDays, HALVES, isScheduleMailed, isWeekDue, LEVELS, nepalDay, nepalTime, SHIFTS, type Shift, showDates, showDay, showDays, weekDays, weekOf, type Attendance, type Employee, type Holiday, type Leave, type Schedule, type StaffSettings, type Wish } from '@/lib/staff-types'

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

/** roles: may add and remove staff and switch roles. That is the super admin. */
export type Person = { user: User; admin: boolean; superAdmin: boolean; roles: boolean; employee: Employee | null; approver: boolean; planner: boolean }
type Allowed = { ok: true; person: Person; db: ReturnType<typeof createAdminClient> } | { ok: false; response: Response }

const numbers = (row: Record<string, unknown>) => ({ ...row, annual_leave: Number(row.annual_leave), sick_leave: Number(row.sick_leave) }) as Employee

/** need: "any" is every employee and admin, "employee" has an active staff record, "approver" is a head or an admin, "planner" is a senior, a head or an admin: they see all wishes and can enter them for others. Only an approver changes a schedule. */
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

/** Who may decide about this person's leave and check-ins. Nobody decides about themselves, except the super admin. */
export function mayDecide(person: Person, subject: Pick<Employee, 'id' | 'level'>) {
  if (person.superAdmin) return true
  if (person.employee?.id === subject.id) return false
  return person.admin || (person.employee?.level === 'head' && subject.level !== 'head')
}

/**
 * Who gets an email when somebody asks for leave:
 *   associate -> seniors, heads, admins and super admins
 *   senior    -> heads, admins and super admins
 *   head      -> admins and super admins
 * It is one email. "To" is who answers it: the heads, or the admins if a head asks or there is no head. All others are in CC.
 */
export async function mailLeaveRequest(db: Db, employee: Employee, leave: Leave) {
  const [staff, admins] = await Promise.all([readEmployees(db, true), allAdminEmails()])
  const others = (level: Employee['level']) => staff.filter((other) => other.level === level && other.id !== employee.id).map((other) => other.email.toLowerCase())
  const heads = employee.level === 'head' ? [] : others('head'), supers = superAdminEmails()
  const normal = admins.filter((email) => !supers.includes(email))
  const to = heads.length ? heads : normal.length ? normal : admins
  const cc = [...new Set([...(employee.level === 'associate' ? others('senior') : []), ...admins])].filter((email) => !to.includes(email))
  const lines = [
    `${employee.full_name}${employee.job_title ? ` (${employee.job_title})` : ''} is asking for leave.`, '',
    `When: ${showDates(leave.start_date, leave.end_date)}${leave.half ? `, ${HALVES[leave.half].toLowerCase()}` : ''}`, `Days: ${showDays(leave.days)}`, `Reason: ${leave.reason}`, '',
  ]
  const subject = `Leave request: ${employee.full_name}, ${showDates(leave.start_date, leave.end_date)}`
  return sendMail({ to, cc, subject, text: [...lines, 'A head or an admin can approve or reject it here:', `${siteConfig.url}/staff/approvals`].join('\n') })
}

/** The admins from the Vercel settings and the ones chosen on the website. */
async function allAdminEmails() {
  const chosen = await everyone().then(({ users }) => users.filter(isAdminUser).map((user) => (user.email || '').toLowerCase())).catch(() => [])
  return [...new Set([...adminEmails(), ...chosen])].filter(Boolean)
}

export async function mailLeaveDecision(employee: Pick<Employee, 'full_name' | 'email'>, leave: Leave, by: string) {
  const answer = leave.status === 'approved' ? 'approved' : 'not approved'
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

export const teamOf = (staff: Employee[], week: string) => staff.filter((row) => row.is_active && row.joined_on <= weekEnd(week))

let cleanedOn = ''
/** Only last month, this month and next month are kept. Runs once a day, when somebody opens the staff page. */
export async function cleanOldRecords(db: Db) {
  const today = nepalDay()
  if (cleanedOn === today) return
  cleanedOn = today
  const { error } = await db.rpc('staff_clean_old', { p_before: staffMonths(today).start })
  if (error) { cleanedOn = ''; console.error('Old staff records were not deleted', error.code) }
}

/** Makes a schedule that nobody made in time, and adds new people to the schedules that are already made. The timer (app/api/timer) starts this, or the first person who opens the staff page before that. */
export async function ensureSchedules(db: Db) {
  const today = nepalDay(), week = weekOf(today), staff = await readEmployees(db, true)
  if (!staff.length) return
  const made = await readSchedules(db, week, addDays(week, 70))
  for (const schedule of made) await addNewPeople(db, staff, schedule, today)
  for (const start of [week, addDays(week, 7)]) {
    const team = teamOf(staff, start)
    if (!isWeekDue(start) || !team.length || made.some((schedule) => schedule.week_start === start)) continue
    const plan = makePlan({ week: start, team, wishes: await readWishes(db, start), leaves: await readLeave(db, start, weekEnd(start)) })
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
  const { data: weeks, error } = await db.from('staff_schedules').select('week_start').limit(500)
  if (error) throw error
  for (const { week_start: week } of (weeks || []) as { week_start: string }[]) {
    for (let attempt = 0; ; attempt++) {
      // Read again each time, so a schedule that somebody saves at this moment is never overwritten.
      const [schedule] = await readSchedules(db, week, week)
      if (!schedule?.plan[id]) break
      const plan = { ...schedule.plan }
      delete plan[id]
      const table = db.from('staff_schedules')
      const change = Object.keys(plan).length ? table.update({ plan, updated_at: new Date().toISOString() }) : table.delete()
      const { data, error: saveError } = await change.eq('week_start', week).eq('updated_at', schedule.updated_at).select('week_start')
      if (saveError) throw saveError
      if (data?.length) break
      if (attempt >= 3) throw new Error('schedule is being changed')
    }
  }
  for (const table of ['staff_attendance', 'staff_leave', 'staff_wishes']) await done(db.from(table).delete().eq('employee_id', id))
  await done(db.from('employees').delete().eq('id', id))
}

/** Says welcome to a new employee and shows where to sign in. There is no password: they use Google with this email address. */
export function mailWelcome({ email, full_name, joined_on }: Pick<Employee, 'email' | 'full_name' | 'joined_on'>) {
  return sendMail({
    to: [email], subject: 'Welcome to the MedGlow Pharmacy team',
    text: [`Namaste ${full_name},`, '', `Welcome to MedGlow Pharmacy! Your first working day is ${showDay(joined_on)}.`, '',
      'Sign in to your staff page here:', `${siteConfig.url}/auth/login?next=/staff`, '',
      `Google asks which account you want to use. Choose this one: ${email}. You do not need a password from us.`, '',
      'On your staff page you can:', '  check in and check out at the shop', '  see your work schedule', '  send your wish for the next week, by Friday 8 pm', '  ask for leave', '',
      'Open the link once on your phone, so that you are ready on your first day.', '', 'MedGlow Pharmacy', siteConfig.url].join('\n'),
  }).catch(() => false)
}

/** Somebody new came after the schedule was made: only their row is added, nobody else's days change. No email: they got the welcome email, and the Saturday email shows their days. */
async function addNewPeople(db: Db, staff: Employee[], schedule: Schedule, today: string) {
  const week = schedule.week_start, team = teamOf(staff, week), fresh = team.filter((member) => !schedule.plan[member.id])
  if (!fresh.length) return
  const leaves = await readLeave(db, week, weekEnd(week)), plan = { ...schedule.plan }
  // People on probation last, so that they can join the other new ones.
  for (const member of [...fresh].sort((a, b) => Number(a.on_probation) - Number(b.on_probation))) plan[member.id] = joinPlan({ week, today, plan, team, leaves, member })
  // If somebody saves this schedule at the same moment, nothing changes here and the next visit adds them.
  const { error } = await db.from('staff_schedules').update({ plan, updated_at: new Date().toISOString() }).eq('week_start', week).eq('updated_at', schedule.updated_at)
  if (error) throw error
}

const shiftText = (shift: Shift) => (shift === 'off' ? 'day off' : `${SHIFTS[shift].name.toLowerCase()} (${SHIFTS[shift].hours})`)

/** Leave was approved: schedules that are already made get somebody else for the shifts that would be empty. Schedules made later count the leave by themselves. */
export async function coverApprovedLeave(db: Db, leave: Leave) {
  const today = nepalDay(), changes: ShiftChange[] = [], gaps: Gap[] = []
  if (leave.half || leave.end_date < today) return { changed: [], empty: [], mailed: undefined }
  const staff = await readEmployees(db, true), from = leave.start_date > today ? leave.start_date : today
  for (const { week_start: week } of await readSchedules(db, from, leave.end_date)) {
    for (let attempt = 0; ; attempt++) {
      // Read again each time, so a schedule that somebody saves at this moment is never overwritten.
      const [[schedule], wishes, leaves] = await Promise.all([readSchedules(db, week, week), readWishes(db, week), readLeave(db, week, weekEnd(week))])
      if (!schedule) break
      const result = coverLeave({ week, today, plan: schedule.plan, team: teamOf(staff, week), wishes, leaves, leave })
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
    to: moved.map((row) => row.email), subject: `Your work schedule changed: ${showDates(leave.start_date, leave.end_date)}`,
    text: [`${nameOf(leave.employee_id)} is on leave, so some days changed. All other days stay the same.`, '', ...moved.flatMap((row) => [row.full_name, ...news.filter((change) => change.id === row.id).map((change) => `  ${lineOf(change)}`), '']), `${siteConfig.url}/staff/schedule`].join('\n'),
  }).catch(() => false) : undefined
  return { changed: changes.map((change) => `${nameOf(change.id)}, ${lineOf(change)}`), empty, mailed }
}

/** One line for the emails while the team is small. */
const headLine = (team: Employee[]) => { const head = coveringHead(team); return head && team.length > 1 ? [`${head.full_name} is at the shop from 7 am to 8 pm, because the team is still small.`, ''] : [] }

/** Who works when, one row for each day. */
function scheduleDays(team: Employee[], week: string, plan: Schedule['plan'], leaves: Leave[]) {
  // Always the same order: the head, seniors, associates, and by name.
  const order = Object.keys(LEVELS), people = [...team].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level) || a.full_name.localeCompare(b.full_name))
  return weekDays(week).map((day, index) => {
    const row = { day: showDay(day).replace(/ \d{4}$/, ''), morning: [] as string[], evening: [] as string[], off: [] as string[] }
    for (const member of people) {
      const shift = plan[member.id]?.[index], leave = leaves.find((item) => item.employee_id === member.id && item.status === 'approved' && item.start_date <= day && item.end_date >= day)
      if (day < member.joined_on) row.off.push(`${member.full_name} (not started yet)`)
      else if (!shift || shift === 'off') row.off.push(member.full_name)
      else if (leave && !leave.half) row.off.push(`${member.full_name} (leave)`)
      else row[shift].push(leave?.half ? `${member.full_name} (leave: ${HALVES[leave.half].toLowerCase()})` : member.full_name)
    }
    return row
  })
}

/** The schedule as an email: a table, and the same as text for mail programs that show no tables. */
function scheduleMail(team: Employee[], week: string, plan: Schedule['plan'], leaves: Leave[], open: string[]) {
  const days = scheduleDays(team, week, plan, leaves), link = `${siteConfig.url}/staff/schedule?week=${week}`, dates = showDates(week, weekEnd(week)), notes = headLine(team).filter(Boolean)
  const text = ['Good morning,', '', `This is the work schedule for ${dates}.`, '', ...days.flatMap((row) => [row.day, `  Morning: ${row.morning.join(', ') || '-'}`, `  Evening: ${row.evening.join(', ') || '-'}`, `  Day off: ${row.off.join(', ') || '-'}`, '']),
    'Morning is 7 am to 3 pm. Evening is 12 pm to 8 pm.', ...notes, '', ...(open.length ? ['Please look at this:', ...open.map((line) => `  ${line}`), ''] : []), 'You can always see the newest schedule here:', link].join('\n')
  const box = 'padding:10px 8px;border:1px solid #d9dee7;text-align:left;vertical-align:top;', head = (name: string, hours = '') => `<th style="${box}background:#123a63;color:#ffffff;font-weight:600">${name}${hours && `<br><span style="font-weight:400;font-size:12px">${hours}</span>`}</th>`
  const cell = (names: string[], style = '') => `<td style="${box}${style}">${names.map(safeHtml).join('<br>') || '-'}</td>`
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.45;color:#1c2733;max-width:640px"><p>Good morning,</p><p>This is the work schedule for <b>${dates}</b>.</p><table style="border-collapse:collapse;width:100%;font-size:14px"><tr>${head('Day')}${head('Morning', '7 am to 3 pm')}${head('Evening', '12 pm to 8 pm')}${head('Day off')}</tr>${days.map((row) => `<tr><td style="${box}font-weight:600;white-space:nowrap">${row.day.replace(', ', '<br>')}</td>${cell(row.morning, 'background:#fff8e6;')}${cell(row.evening, 'background:#eaf1fa;')}${cell(row.off, 'color:#5b6675;')}</tr>`).join('')}</table>${notes.map((line) => `<p>${safeHtml(line)}</p>`).join('')}${open.length ? `<p><b>Please look at this:</b><br>${open.map(safeHtml).join('<br>')}</p>` : ''}<p>You can always see the newest schedule on your <a href="${link}" style="color:#123a63">staff page</a>.</p><p>MedGlow Pharmacy</p></div>`
  return { text, html }
}

/**
 * Sends an email once for a week. The events open app/api/timer twice, so a small file remembers what was sent.
 * If the email fails, the file is taken away again and the second event tries once more.
 */
async function sendOnce(name: string, week: string, mail: Parameters<typeof sendMail>[0]) {
  const fileOf = (start: string) => `settings/${name}-sent-${start}.json`
  try { await saveFile(fileOf(week), JSON.stringify({ week, at: new Date().toISOString() }), 'application/json', false) } catch (error) {
    if (/already exists|duplicate/i.test((error as Error).message)) return
    throw error
  }
  if (!(await sendMail(mail).catch(() => false))) { await deleteFile(fileOf(week)); throw new Error(`the ${name} email was not sent`) }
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
  if (clashes.length && superAdminEmails().length) await sendOnce('clash', week, clashMail(week, clashes))
}

/** Every Friday at 8 am all employees are asked for their wishes by 8 pm. Wishes stay open until midnight, so that clashes can still be solved. Nobody is asked when the schedule is already published. */
export async function mailWishReminder(db: Db, now = Date.now()) {
  const today = nepalDay(now), week = addDays(today, 2)
  if (weekOf(week) !== week || now < Date.parse(nepalTime(today, '07:30')) || now > Date.parse(nepalTime(today, '20:00'))) return
  const team = teamOf(await readEmployees(db, true), week)
  if (!team.length || (await readSchedules(db, week, week)).length) return
  await sendOnce('wishes', week, {
    to: team.map((member) => member.email), subject: `Please send your wish for next week by 8 pm today: ${showDates(week, weekEnd(week))}`,
    text: ['Good morning,', '', `Do you have a wish for ${showDates(week, weekEnd(week))}? Please send the day off and the shifts you would like by 8 pm today. Talk with your team first, so that not everybody wants the same day.`, '',
      `${siteConfig.url}/staff/wishes`, '', 'If your wish is already there and still right, or any day is fine for you, you do not need to do anything.',
      'The schedule is made from the wishes, and everybody gets it by email tomorrow at 10 am.'].join('\n'),
  })
}

/** Every Saturday at 10 am all employees get the schedule of the next week, also when somebody published it days before. Publishing or changing a schedule never sends an email. */
export async function mailSaturdaySchedule(db: Db, now = Date.now()) {
  const today = nepalDay(now), week = addDays(today, 1)
  if (weekOf(week) !== week || now < Date.parse(nepalTime(today, '09:30'))) return
  const [staff, [schedule], leaves] = await Promise.all([readEmployees(db, true), readSchedules(db, week, week), readLeave(db, week, weekEnd(week))])
  const team = teamOf(staff, week).filter((member) => schedule?.plan[member.id])
  if (!schedule || !team.length) return
  // Everybody reads this email, so it names empty shifts but never who is on probation. The people who make the schedule see that on its page.
  const open = shiftProblems({ week, plan: schedule.plan, team: team.map((member) => ({ ...member, name: member.full_name, on_probation: false })), leaves })
  await sendOnce('schedule', week, {
    to: team.map((member) => member.email), subject: `Work schedule for next week: ${showDates(week, weekEnd(week))}`,
    ...scheduleMail(team, week, schedule.plan, leaves, open),
  })
}
