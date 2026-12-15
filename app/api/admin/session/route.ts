import { getAdminUser } from '@/lib/admin-auth'

export async function GET() {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access denied' }, { status: 401 })
  return Response.json({ authenticated: true })
}
