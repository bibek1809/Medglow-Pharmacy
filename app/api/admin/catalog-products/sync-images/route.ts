import { getAdminUser } from '@/lib/admin-auth'
import { linkPhotos } from '@/lib/link-photos'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  return linkPhotos()
}
