import { getAdminUser } from '@/lib/admin-auth'
import { createClient } from '@/lib/supabase/server'

export async function GET() {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access denied' }, { status: 401 })
  return Response.json({ authenticated: true })
}

/** Log out on this device. */
export async function DELETE() {
  const supabase = await createClient()
  await supabase.auth.signOut({ scope: 'local' })
  return Response.json({ success: true })
}
