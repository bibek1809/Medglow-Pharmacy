import type { User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

// Admins are identified by e-mail allow-list (ADMIN_EMAILS / SUPABASE_ADMIN_EMAIL)
// or by app_metadata.is_admin, which only the service role can set.
// Never trust user_metadata: users can write it themselves when signing up.
export function adminEmails() {
  const list = `${process.env.ADMIN_EMAILS || ''},${process.env.SUPABASE_ADMIN_EMAIL || 'pharmacymedglow@gmail.com'}`
  return list.split(',').map((email) => email.trim().toLowerCase()).filter(Boolean)
}

/** The people named in the Vercel settings. Only they can add or remove other admins (Admin -> Team). */
export function isOwner(user: User | null | undefined) {
  return !!user?.email && adminEmails().includes(user.email.toLowerCase())
}

export function isAdminUser(user: User | null | undefined) {
  if (!user) return false
  if (user.app_metadata?.is_admin === true) return true
  return isOwner(user)
}

export async function getAdminUser() {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !isAdminUser(data.user)) return null
  return data.user
}
