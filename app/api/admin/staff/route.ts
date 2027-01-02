import { after } from 'next/server'
import { normalizePhone, text } from '@/lib/form-input'
import { isAdminUser } from '@/lib/admin-auth'
import { cleanEmail, everyone, nameOf } from '@/lib/people'
import { allow, broken, cleanOldRecords, deleteEmployee, changePartTime, ensureSchedules, fail, isId, mailWelcome, readCollected, readEmployees, readSettings, reply, writeCollected } from '@/lib/staff'
import { isDay, isPartWeek, LEVELS, nepalDay, PART_HOURS, type Employee } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

const ONLY_SUPER = 'Only the super admin can add, change or remove staff.'

/** Employees, and the logins that can become one. */
export async function GET(request: Request) {
  const access = await allow(request, 'admin')
  if (!access.ok) return access.response
  const { db, person } = access
  try {
    await cleanOldRecords(db) // also counts the collected days
    const [employees, settings, { users }, collected] = await Promise.all([readEmployees(db), readSettings(db), everyone(), readCollected(db)])
    const taken = new Set(employees.map((row) => row.email))
    const logins = !person.roles ? [] : users.flatMap((user) => user.email && user.email_confirmed_at && !taken.has(user.email.toLowerCase()) ? [{ email: user.email.toLowerCase(), name: nameOf(user) }] : []).sort((a, b) => a.email.localeCompare(b.email)).slice(0, 3000)
    const last = new Map(users.map((user) => [user.id, user.last_sign_in_at || null]))
    // The admin login is open on the shop computer, so private details stay with the super admin.
    return reply({ employees: employees.map((row) => ({ ...row, ...(person.roles ? {} : { address: '', emergency_contact: '' }), lastLogin: row.user_id ? last.get(row.user_id) || null : null, collected: collected(row.id) })), logins, settings, today: nepalDay(), canChangeRoles: person.roles })
  } catch (error) { return broken('employees not read', error) }
}

function readForm(body: Record<string, unknown>) {
  const phone = String(body.phone ?? '').trim() ? normalizePhone(body.phone) : ''
  const annual = Number(body.annual_leave), sick = Number(body.sick_leave), off = body.weekly_off === null ? null : Number(body.weekly_off)
  const full_name = text(body.full_name, 80)
  if (full_name.length < 2) return 'Please write the full name.'
  if (phone === null) return 'Please check the mobile number.'
  if (!Object.hasOwn(LEVELS, String(body.level))) return 'Please choose the type: head, senior or associate.'
  if (!isDay(body.joined_on) || body.joined_on < '2000-01-01') return 'Please choose the first working day.'
  if (off !== null && (!Number.isInteger(off) || off < 0 || off > 6)) return 'Please choose the weekly day off.'
  if (body.level !== 'head' && body.part_time === true && !isPartWeek(body.part_hours)) return 'Please check the part-time hours: 1 to 6 working days, and every day ends later than it starts.'
  if (![annual, sick].every((days) => days >= 0 && days <= 365 && Number.isInteger(days * 2))) return 'Leave days must be whole or half numbers.'
  return { full_name, phone, address: text(body.address, 200), emergency_contact: text(body.emergency_contact, 120), job_title: text(body.job_title, 80), level: String(body.level), joined_on: body.joined_on, annual_leave: annual, sick_leave: sick, ...workType(body) }
}

/** A head always works full-time, and probation is only about the schedule, so nobody part-time needs it. */
function workType(body: Record<string, unknown>) {
  const part_time = body.level !== 'head' && body.part_time === true
  // A head has no usual day off: the schedule chooses it. Without a weekly day off nobody has a usual one.
  const weekly_rest = part_time || body.weekly_rest !== false, weekly_off = body.level === 'head' || !weekly_rest ? null : body.weekly_off === null ? 6 : Number(body.weekly_off)
  return { part_time, part_hours: part_time ? String(body.part_hours) : PART_HOURS, weekly_rest, weekly_off, on_probation: !part_time && body.level === 'associate' && body.on_probation === true }
}

/** Only the super admin: makes an existing login an employee. An email that never signed in gets an account without a password; Google opens it. */
export async function POST(request: Request) {
  const access = await allow(request, 'admin')
  if (!access.ok) return access.response
  const { db, person } = access
  if (!person.roles) return fail(ONLY_SUPER, 409)
  const body = await request.json().catch(() => null)
  const email = cleanEmail(body?.email)
  if (!email) return fail('Please check the email address.')
  const form = readForm(body)
  if (typeof form === 'string') return fail(form)
  try {
    const { users } = await everyone()
    let user = users.find((item) => item.email?.toLowerCase() === email)
    if (user && !user.email_confirmed_at) return fail('This email is not confirmed yet. Ask them to sign in on the website with Google once, then add them here.', 409)
    if (isAdminUser(user)) return fail('This person is an admin. Admins do not check in, so they are not on the staff list.', 409)
    if (!user) {
      const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true })
      if (error || !data.user) throw error || new Error('no user')
      user = data.user
    }
    const today = nepalDay()
    const { error } = await db.from('employees').insert({ ...form, email, user_id: user.id, tracked_from: form.joined_on > today ? form.joined_on : today, created_by: person.user.email || '' })
    if (error?.code === '23505') return fail('This person is already on the staff list.', 409)
    if (error) throw error
    const { error: markError } = await db.auth.admin.updateUserById(user.id, { app_metadata: { is_staff: true } })
    if (markError) {
      await db.from('employees').delete().eq('user_id', user.id)
      throw markError
    }
    const mailed = await mailWelcome({ email, full_name: form.full_name, joined_on: form.joined_on, part_time: form.part_time })
    // Schedules that are already made get a row for this person. Nobody else's days change.
    after(() => ensureSchedules(db).catch((problem) => console.error('New person not in the schedule yet', problem?.code || 'unknown error')))
    return reply({ success: true, mailed }, 201)
  } catch (error) { return broken('employee not added', error) }
}

/** Only the super admin: changes the details, the role, and full-time or part-time. */
export async function PATCH(request: Request) {
  const access = await allow(request, 'admin')
  if (!access.ok) return access.response
  const { db, person } = access
  if (!person.roles) return fail(ONLY_SUPER, 409)
  const body = await request.json().catch(() => null)
  if (!isId(body?.id)) return fail('Invalid person.')
  const now = new Date().toISOString()
  try {
    const { data, error } = await db.from('employees').select('*').eq('id', body.id).maybeSingle()
    if (error) throw error
    const row = data as Employee | null
    if (!row) return fail('This person was not found. Refresh the list.', 404)
    const form = readForm(body), hand = Number(body.collected_by_hand ?? NaN)
    if (typeof form === 'string') return fail(form)
    if (!Number.isNaN(hand) && !(Math.abs(hand) <= 100 && Number.isInteger(hand * 2))) return fail('Collected days must be whole or half numbers.')
    // The schedules first: after a problem here the old hours are still known, so saving again finishes the work.
    if (form.part_time) await changePartTime(db, { ...row, ...form } as Employee, row)
    if (!Number.isNaN(hand)) await writeCollected(db, row.id, hand)
    const { error: saveError } = await db.from('employees').update({ ...form, updated_at: now }).eq('id', row.id)
    if (saveError) throw saveError
    after(() => ensureSchedules(db).catch((problem) => console.error('Changed person not in the schedule yet', problem?.code || 'unknown error')))
    return reply({ success: true })
  } catch (error) { return broken('employee not changed', error) }
}

/** Only the super admin: removes somebody who left, with everything that belongs to them. This cannot be undone. */
export async function DELETE(request: Request) {
  const access = await allow(request, 'admin')
  if (!access.ok) return access.response
  const { db, person } = access
  if (!person.roles) return fail(ONLY_SUPER, 409)
  const body = await request.json().catch(() => null)
  if (!isId(body?.id)) return fail('Invalid person.')
  try {
    const { data: row, error } = await db.from('employees').select('id, user_id').eq('id', body.id).maybeSingle()
    if (error) throw error
    if (!row) return fail('This person was not found. Refresh the list.', 404)
    await deleteEmployee(db, row.id)
    if (row.user_id) {
      const { error: markError } = await db.auth.admin.updateUserById(row.user_id, { app_metadata: { is_staff: false } })
      if (markError) console.error('Staff mark not removed from the login', markError.code)
    }
    return reply({ success: true })
  } catch (error) { return broken('employee not removed', error) }
}
