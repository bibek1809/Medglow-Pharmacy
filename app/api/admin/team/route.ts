import type { User } from '@supabase/supabase-js'
import { getAdminUser, isAdminUser, isOwner } from '@/lib/admin-auth'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const MAX_TEAM = 20
const PAGE = 1000
const denied = () => Response.json({ error: 'Admin access required' }, { status: 403 })
const failed = (error: unknown) => {
  console.error('Team could not be read or changed', error instanceof Error ? error.message : 'unknown error')
  return Response.json({ error: 'This did not work. Please try again.' }, { status: 503 })
}

async function everyone() {
  const db = createAdminClient()
  const users: User[] = []
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: PAGE })
    if (error) throw error
    users.push(...(data.users as User[]))
    if (data.users.length < PAGE) break
  }
  return { db, users }
}

function toMember(user: User) {
  const name = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.slice(0, 80) : ''
  return { id: user.id, email: user.email || '', name, owner: isOwner(user), lastLogin: user.last_sign_in_at || null }
}

/** Everyone who can open the admin portal, the owner first. */
export async function GET() {
  const admin = await getAdminUser()
  if (!admin) return denied()
  try {
    const { users } = await everyone()
    const team = users.filter(isAdminUser).map(toMember).sort((a, b) => Number(b.owner) - Number(a.owner) || a.email.localeCompare(b.email))
    return Response.json({ team, canChange: isOwner(admin) })
  } catch (error) { return failed(error) }
}

/** Only the owner decides who is an admin, so a helper cannot let other people in. */
async function ownerOnly(request: Request) {
  const admin = await getAdminUser()
  if (!admin) return denied()
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!isOwner(admin)) return Response.json({ error: 'Only the owner can change the team.' }, { status: 409 })
  return null
}

export async function POST(request: Request) {
  const problem = await ownerOnly(request)
  if (problem) return problem
  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@,<>"]+@[^\s@,<>"]+\.[a-z]{2,}$/.test(email)) return Response.json({ error: 'Please check the email address.' }, { status: 400 })
  try {
    const { db, users } = await everyone()
    const known = users.find((user) => user.email?.toLowerCase() === email)
    if (known && isAdminUser(known)) return Response.json({ error: 'This person is already an admin.' }, { status: 409 })
    if (users.filter(isAdminUser).length >= MAX_TEAM) return Response.json({ error: `A team can have up to ${MAX_TEAM} admins. Remove someone first.` }, { status: 409 })
    // Someone could have typed this email without owning it. Signing in with Google proves that it is theirs.
    if (known && !known.email_confirmed_at) return Response.json({ error: 'This email is not confirmed yet. Ask them to sign in on the website with Google once, then add them here.' }, { status: 409 })
    const rights = { app_metadata: { is_admin: true } }
    // A new person gets an account without a password. Google sign-in with the same email opens it.
    const { error } = known ? await db.auth.admin.updateUserById(known.id, rights) : await db.auth.admin.createUser({ email, email_confirm: true, ...rights })
    if (error) throw error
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
    if (isOwner(data.user)) return Response.json({ error: 'The owner cannot be removed.' }, { status: 409 })
    const { error: updateError } = await db.auth.admin.updateUserById(body.id, { app_metadata: { is_admin: false } })
    if (updateError) throw updateError
    return Response.json({ success: true })
  } catch (error) { return failed(error) }
}
