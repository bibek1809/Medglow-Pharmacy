import { getTeamMember } from '@/lib/admin-auth'
import { isUuid } from '@/lib/chat-types'
import { openChatMedia } from '@/lib/chats'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const SHOW = /^(image\/(jpeg|png|webp|gif)|audio\/[\w.+-]+|video\/(mp4|3gpp|webm|quicktime)|application\/pdf)$/

/** The photo or voice message of a customer, only for the team. Meta keeps it for a few days, the website keeps no copy. */
export async function GET(request: Request) {
  if (!(await getTeamMember())) return Response.json({ error: 'Team access required' }, { status: 403 })
  const id = new URL(request.url).searchParams.get('id')
  if (!isUuid(id)) return new Response('Not found', { status: 404 })
  const { data } = await createAdminClient().from('chat_messages').select('media').eq('id', id).maybeSingle()
  const answer = data?.media ? await openChatMedia(data.media) : null
  if (!answer) return new Response('Not available any more', { status: 404 })
  const type = (answer.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), shown = SHOW.test(type)
  return new Response(answer.body, { headers: {
    'Content-Type': shown ? type : 'application/octet-stream',
    'Content-Disposition': `${shown ? 'inline' : 'attachment'}; filename="${shown ? type.split('/')[0] : 'file'}"`,
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'private, max-age=3600',
  } })
}
