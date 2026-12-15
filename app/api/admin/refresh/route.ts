import { getAdminUser } from '@/lib/admin-auth'
import { refreshWebsite } from '@/lib/refresh-website'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

export const dynamic = 'force-dynamic'

/** Shows changes that were made directly in Supabase on every page at once. */
export async function POST(request: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  refreshWebsite()
  return Response.json({ ok: true })
}
