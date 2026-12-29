import { getAdminUser } from '@/lib/admin-auth'
import { readNotices } from '@/lib/notices'

export const dynamic = 'force-dynamic'

/** Emails that failed while nobody was looking. */
export async function GET() {
  if (!(await getAdminUser())) return Response.json({ notices: [] })
  const notices = await readNotices().catch(() => [])
  return Response.json({ notices }, { headers: { 'Cache-Control': 'private, no-store' } })
}
