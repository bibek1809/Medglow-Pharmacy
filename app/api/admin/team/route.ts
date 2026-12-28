import type { User } from '@supabase/supabase-js'
import { canChooseAdmins, getAdminUser, isAdminUser, isOwner, isSuperAdmin } from '@/lib/admin-auth'
import { cleanEmail, everyone, nameOf } from '@/lib/people'
import { text } from '@/lib/form-input'
import { readSettings } from '@/lib/staff'
import { LEVELS, nepalDay, type Level } from '@/lib/staff-types'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const MAX_TEAM = 20
const denied = () => Response.json({ error: 'Admin access required' }, { status: 403 })
const failed = (error: unknown) => {
  console.error('Team could not be read or changed', error instanceof Error ? error.message : 'unknown error')
  return Response.json({ error: 'This did not work. Please try again.' }, { status: 503 })
}

function toMember(user: User) {
  return { id: user.id, email: user.email || '', name: nameOf(user), owner: isOwner(user), superAdmin: isSuperAdmin(user), lastLogin: user.last_sign_in_at || null }
}

/** Everyone who can open the admin portal, the super admin first. */
export async function GET() {
  const admin = await getAdminUser()
  if (!admin) return denied()
  try {
    const { users } = await everyone()
    const team = users.filter(isAdminUser).map(toMember).sort((a, b) => Number(b.superAdmin) - Number(a.superAdmin) || Number(b.owner) - Number(a.owner) || a.email.localeCompare(b.email))
    if (!canChooseAdmins(admin)) return Response.json({ team, canChange: false })
    // The super admin also sees every login and its role. Until the staff tables exist, only admins and customers.
    const { data: staff, error } = await createAdminClient().from('employees').select('user_id, full_name, level').eq('is_active', true)
    if (error) console.error('Roles of the staff could not be read', error.code)
    const levels = new Map((staff || []).map((row) => [row.user_id, row]))
    const people = users.filter((user) => user.email).map((user) => { const row = levels.get(user.id); return { ...toMember(user), name: row?.full_name || nameOf(user), confirmed: !!user.email_confirmed_at, admin: isAdminUser(user), level: (row?.level || null) as Level | null } })
      .sort((a, b) => Number(b.superAdmin) - Number(a.superAdmin) || Number(b.admin) - Number(a.admin) || Number(!!b.level) - Number(!!a.level) || (b.lastLogin || '').localeCompare(a.lastLogin || ''))
    return Response.json({ team, canChange: true, people, staffReady: !error })
  } catch (error) { return failed(error) }
}

/** Only the super admin decides who is an admin, so a helper cannot let other people in. */
async function ownerOnly(request: Request) {
  const admin = await getAdminUser()
  if (!admin) return denied()
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!canChooseAdmins(admin)) return Response.json({ error: 'Only the super admin can change the admins.' }, { status: 409 })
  return null
}

export async function POST(request: Request) {
  const problem = await ownerOnly(request)
  if (problem) return problem
  const body = await request.json().catch(() => null)
  const email = cleanEmail(body?.email)
  if (!email) return Response.json({ error: 'Please check the email address.' }, { status: 400 })
  try {
    const { db, users } = await everyone()
    const known = users.find((user) => user.email?.toLowerCase() === email)
    if (known && isAdminUser(known)) return Response.json({ error: 'This person is already an admin.' }, { status: 409 })
    if (users.filter(isAdminUser).length >= MAX_TEAM) return Response.json({ error: `A team can have up to ${MAX_TEAM} admins. Remove someone first.` }, { status: 409 })
    // Someone could have typed this email without owning it. Signing in with Google proves that it is theirs.
    if (known && !known.email_confirmed_at) return Response.json({ error: 'This email is not confirmed yet. Ask them to sign in on the website with Google once, then add them here.' }, { status: 409 })
    const rights = { app_metadata: { is_admin: true, is_staff: false } }
    // A new person gets an account without a password. Google sign-in with the same email opens it.
    const { error } = known ? await db.auth.admin.updateUserById(known.id, rights) : await db.auth.admin.createUser({ email, email_confirm: true, ...rights })
    if (error) throw error
    if (known?.app_metadata?.is_staff) {
      const { error: closeError } = await db.from('employees').update({ is_active: false, updated_at: new Date().toISOString() }).eq('user_id', known.id)
      if (closeError) throw closeError
    }
    return Response.json({ success: true }, { status: 201 })
  } catch (error) { return failed(error) }
}

/** Takes the admin rights away at once. The person stays a normal customer. */
export async function DELETE(request: Request) {
  const problem = await ownerOnly(request)
  if (problem) return problem
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id)) return Response.json({ error: 'Invalid person.' }, { status: 400 })
  try {
    const db = createAdminClient()
    const { data, error } = await db.auth.admin.getUserById(body.id)
    if (error || !data.user) return Response.json({ error: 'This person was not found. Refresh the list.' }, { status: 409 })
    if (isOwner(data.user)) return Response.json({ error: 'This admin is set in the Vercel settings and cannot be removed here.' }, { status: 409 })
    const { error: updateError } = await db.auth.admin.updateUserById(body.id, { app_metadata: { is_admin: false } })
    if (updateError) throw updateError
    return Response.json({ success: true })
  } catch (error) { return failed(error) }
}

/** Gives one login a role: customer, admin, or staff as head, senior or associate. Admins do not check in, so they are not on the staff list. */
export async function PATCH(request: Request) {
  const problem = await ownerOnly(request)
  if (problem) return problem
  const body = await request.json().catch(() => null)
  const level = body?.admin === true ? null : body?.level ?? null
  if (typeof body?.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.admin !== 'boolean' || (level !== null && !Object.hasOwn(LEVELS, String(level)))) return Response.json({ error: 'Invalid role.' }, { status: 400 })
  try {
    const { db, users } = await everyone()
    const user = users.find((item) => item.id === body.id)
    if (!user?.email) return Response.json({ error: 'This person was not found. Refresh the list.' }, { status: 409 })
    if (isOwner(user) && !body.admin) return Response.json({ error: 'This admin is set in the Vercel settings and cannot be removed here.' }, { status: 409 })
    if (!user.email_confirmed_at && (body.admin || level)) return Response.json({ error: 'This email is not confirmed yet. Ask them to sign in on the website with Google once.' }, { status: 409 })
    if (body.admin && !isAdminUser(user) && users.filter(isAdminUser).length >= MAX_TEAM) return Response.json({ error: `A team can have up to ${MAX_TEAM} admins. Remove someone first.` }, { status: 409 })

    const { data: row, error } = await db.from('employees').select('id, level, is_active').eq('user_id', user.id).maybeSingle()
    if (error && level) return Response.json({ error: 'The staff tables are not in the database yet. Run supabase/migrations/20261228000000_staff.sql in Supabase.' }, { status: 503 })
    const mark = async () => {
      const { error: markError } = await db.auth.admin.updateUserById(user.id, { app_metadata: { is_staff: !!level, ...(isOwner(user) ? {} : { is_admin: body.admin }) } })
      if (markError) throw markError
    }
    // The table first, because it decides what an employee may do. The mark on the login only opens the page.
    if (level) {
      const today = nepalDay(), usual = level === 'head' ? { weekly_off: null } : {}
      if (row) {
        if (row.level !== level || !row.is_active) {
          const { error: saveError } = await db.from('employees').update({ level, is_active: true, ...(row.level !== level ? usual : {}), ...(row.is_active ? {} : { tracked_from: today }), updated_at: new Date().toISOString() }).eq('id', row.id)
          if (saveError) throw saveError
        }
      } else {
        const settings = await readSettings(db)
        const { error: addError } = await db.from('employees').insert({ user_id: user.id, email: user.email.toLowerCase(), full_name: text(nameOf(user), 80).length > 1 ? nameOf(user) : user.email.split('@')[0].slice(0, 78).padEnd(2, '.'), level, weekly_off: 6, ...usual, joined_on: today, tracked_from: today, annual_leave: settings.annual_leave, sick_leave: settings.sick_leave, created_by: 'Users and roles' })
        if (addError) throw addError
      }
    } else if (row?.is_active) {
      const { error: closeError } = await db.from('employees').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', row.id)
      if (closeError) throw closeError
    }
    await mark()
    return Response.json({ success: true })
  } catch (error) { return failed(error) }
}
