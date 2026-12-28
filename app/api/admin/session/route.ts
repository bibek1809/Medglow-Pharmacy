import { getViewer } from '@/lib/admin-auth'
import { signOutHere } from '@/lib/supabase/server'

export async function GET() {
  if (!(await getViewer())) return Response.json({ error: 'Admin access denied' }, { status: 401 })
  return Response.json({ authenticated: true })
}

/** Log out on this device. */
export async function DELETE() {
  await signOutHere()
  return Response.json({ success: true })
}
