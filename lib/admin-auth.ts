import type { User } from '@supabase/supabase-js'
import { createAdminClient, createClient } from '@/lib/supabase/server'

// Admins are identified by e-mail allow-list (ADMIN_EMAILS / SUPABASE_ADMIN_EMAIL)
// or by app_metadata.is_admin, which only the service role can set.
// Never trust user_metadata: users can write it themselves when signing up.
//
// Super admins are only the emails in SUPER_ADMIN_EMAILS (Vercel -> Environment Variables). They can do everything an
// admin can, and only they choose the admins. Nobody can become one through the website.
// Employees have app_metadata.is_staff. It opens the staff page; the "employees" table says what they may do there.
// They also look at everything in the website section (getViewer), but only admins change something there (getAdminUser).
// One exception: part-time employees also change photos and details of products (getProductEditor).

const emails = (value: string | undefined) => (value || '').split(',').map((email) => email.trim().toLowerCase()).filter(Boolean)

export const superAdminEmails = () => emails(process.env.SUPER_ADMIN_EMAILS)
export const adminEmails = () => [...new Set([...superAdminEmails(), ...emails(process.env.ADMIN_EMAILS), ...emails(process.env.SUPABASE_ADMIN_EMAIL || 'pharmacymedglow@gmail.com')])]

export function isSuperAdmin(user: User | null | undefined) {
  return !!user?.email && superAdminEmails().includes(user.email.toLowerCase())
}

/** The people named in the Vercel settings. They cannot be removed on the website. */
export function isOwner(user: User | null | undefined) {
  return !!user?.email && adminEmails().includes(user.email.toLowerCase())
}

/** Who may add or remove admins: the super admin. While none is set in Vercel, the people named there. */
export function canChooseAdmins(user: User | null | undefined) {
  return superAdminEmails().length ? isSuperAdmin(user) : isOwner(user)
}

export function isAdminUser(user: User | null | undefined) {
  if (!user) return false
  if (user.app_metadata?.is_admin === true) return true
  return isOwner(user)
}

export const isStaffUser = (user: User | null | undefined) => user?.app_metadata?.is_staff === true

/** The page that opens first after signing in, or null for a customer. */
export function homeOf(user: User | null | undefined) {
  return isAdminUser(user) ? '/admin' : isStaffUser(user) ? '/staff' : null
}

/** Where a team member lands after signing in: the staff page they asked for, or else their own home. */
export function homeAfterSignIn(user: User | null | undefined, wanted: string) {
  const home = homeOf(user)
  return home && /^\/staff(\/|$)/.test(wanted) ? wanted : home
}

async function signedIn() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  return error ? null : data.user
}

export async function getAdminUser() {
  const user = await signedIn()
  return isAdminUser(user) ? user : null
}

/** An admin or somebody on the staff list, and whether they work part-time. */
export async function getTeamMember() {
  const user = await signedIn()
  if (user && isAdminUser(user)) return { user, admin: true, partTime: false, name: '' }
  if (!user || !isStaffUser(user)) return null
  // The table decides, not the login: a person who left loses access at once.
  const { data } = await createAdminClient().from('employees').select('*').eq('user_id', user.id).eq('is_active', true).maybeSingle()
  return data ? { user, admin: false, partTime: data.part_time === true, name: String(data.full_name || '') } : null
}

/** Who may look at orders, products and the rest of the website section: admins, and everybody on the staff list. */
export async function getViewer() {
  return (await getTeamMember())?.user ?? null
}

/** Who may change a product: admins everything, part-time employees the photo and the details (see PART_TIME_FIELDS). */
export async function getProductEditor() {
  const member = await getTeamMember()
  return member && (member.admin || member.partTime) ? member : null
}

/** Everybody who works in the shop now, for choosing a name on the shop computer. */
export async function getColleagues() {
  const { data } = await createAdminClient().from('employees').select('id,full_name').eq('is_active', true).order('full_name')
  return (data || []).map((person) => ({ id: String(person.id), name: String(person.full_name) }))
}

/**
 * The person who does this step. An employee is known by the login. The shop computer has one login for everybody,
 * so there somebody chooses a name. null: no name was chosen.
 */
export async function workerName(member: NonNullable<Awaited<ReturnType<typeof getTeamMember>>>, who: unknown) {
  if (!member.admin) return member.name
  const chosen = typeof who === 'string' && who ? (await getColleagues()).find((person) => person.id === who)?.name : ''
  return chosen || (isSuperAdmin(member.user) ? 'Admin' : null)
}

export async function getSuperAdmin() {
  const user = await signedIn()
  return isSuperAdmin(user) ? user : null
}

/** Anybody who is signed in: the caller decides what this person may see. */
export async function getSignedIn() {
  return signedIn().catch(() => null)
}
