import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/server'

const PAGE = 1000

/** Every login of the website: customers, employees and admins. Server only. */
export async function everyone() {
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

export const nameOf = (user: User) => typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.replace(/\s+/g, ' ').trim().slice(0, 80) : ''
export const cleanEmail = (value: unknown) => {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return email.length <= 254 && /^[^\s@,<>"]+@[^\s@,<>"]+\.[a-z]{2,}$/.test(email) ? email : ''
}
