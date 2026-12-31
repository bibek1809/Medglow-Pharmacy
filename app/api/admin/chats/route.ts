import { getTeamMember } from '@/lib/admin-auth'
import { answerUntil, CHAT_DAYS, isUuid, tooLong, type Chat } from '@/lib/chat-types'
import { chatsReady, sendChatText } from '@/lib/chats'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const wrong = (error: string, status = 400) => Response.json({ error }, { status })
const SETUP = 'The chats are not set up yet. Please run the script 20261231000000_chats.sql in Supabase first.'
const failed = (error: { code?: string }) => { console.error('Chats', error.code); return wrong(['42P01', 'PGRST205'].includes(error.code || '') ? SETUP : 'The chats could not be loaded. Please try again.', 503) }
const SECRET = { headers: { 'Cache-Control': 'private, no-store' } }

type Member = NonNullable<Awaited<ReturnType<typeof getTeamMember>>>
/** The name the team sees. Everybody at the shop computer uses the admin login, so that one is called "Shop computer". */
async function nameOf(member: Member) {
  const { data } = await createAdminClient().from('employees').select('full_name').eq('user_id', member.user.id).maybeSingle()
  if (data?.full_name) return String(data.full_name).slice(0, 80)
  return member.user.email === 'pharmacymedglow@gmail.com' ? 'Shop computer' : 'Admin'
}

let cleanedAt = 0
/** Chats without a message for 90 days are erased, once an hour at most. */
async function eraseOld() {
  if (Date.now() - cleanedAt < 3_600_000) return
  cleanedAt = Date.now()
  await createAdminClient().from('chats').delete().lt('last_message_at', new Date(cleanedAt - CHAT_DAYS * 86_400_000).toISOString())
}

export async function GET(request: Request) {
  const member = await getTeamMember()
  if (!member) return wrong('Team access required', 403)
  const params = new URL(request.url).searchParams, db = createAdminClient(), open = params.get('open')
  if (params.get('count')) {
    const { data, error } = await db.from('chats').select('id').eq('status', 'open').eq('last_from', 'customer').limit(500)
    return error ? failed(error) : Response.json({ waiting: data.length }, SECRET)
  }
  await eraseOld()
  const status = params.get('status') === 'done' ? 'done' : 'open'
  const [chats, one, messages] = await Promise.all([
    db.from('chats').select('*').eq('status', status).order('last_message_at', { ascending: false }).limit(200),
    isUuid(open) ? db.from('chats').select('*').eq('id', open).maybeSingle() : null,
    isUuid(open) ? db.from('chat_messages').select('id,chat_id,sender,kind,body,media,sent_by,status,error,sent_at').eq('chat_id', open).order('sent_at', { ascending: false }).order('created_at', { ascending: false }).limit(300) : null,
  ])
  const error = chats.error || one?.error || messages?.error
  if (error) return failed(error)
  return Response.json({ chats: chats.data, chat: one?.data ?? null, messages: (messages?.data || []).reverse(), me: member.user.id, admin: member.admin, ready: chatsReady() }, SECRET)
}

const find = async (id: unknown) => {
  if (!isUuid(id)) return null
  const { data, error } = await createAdminClient().from('chats').select('*').eq('id', id).maybeSingle()
  if (error) throw new Error(error.code)
  return data as Chat | null
}
const note = (chat: string, body: string) => createAdminClient().from('chat_messages').insert({ chat_id: chat, sender: 'note', body })

/** Sends one answer. The browser gives the message its number, so pressing twice or a slow network never sends it twice. */
export async function POST(request: Request) {
  const member = await getTeamMember()
  if (!member) return wrong('Team access required', 403)
  if (!isTrustedMutationOrigin(request)) return wrong('Untrusted request origin', 403)
  const body = await request.json().catch(() => null), text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!isUuid(body?.id)) return wrong('Reload the page and try again.')
  const chat = await find(body.chatId).catch(() => undefined)
  if (chat === undefined) return wrong('The message was not sent. Please try again.', 503)
  if (!chat) return wrong('This chat was erased.', 404)
  if (!text) return wrong('Write a message first.')
  if (tooLong(chat.channel, text)) return wrong('This message is too long. Please send it in two parts.')
  if (chat.assigned_to && chat.assigned_to !== member.user.id) return wrong(`${chat.assigned_name} answers this chat. Take it over first.`, 409)
  if (answerUntil(chat) <= Date.now()) return wrong('More than 24 hours since the last message of the customer. Please call them, or wait until they write again.', 409)

  const db = createAdminClient(), name = await nameOf(member), at = new Date().toISOString()
  // Two people may press Send at the same moment: only one gets the chat.
  if (!chat.assigned_to) {
    const { data: mine, error } = await db.from('chats').update({ assigned_to: member.user.id, assigned_name: name }).eq('id', chat.id).is('assigned_to', null).select('id')
    if (error) return wrong('The message was not sent. Please try again.', 503)
    if (!mine.length) return wrong('Somebody else has just taken this chat.', 409)
  }
  const { error } = await db.from('chat_messages').insert({ id: body.id, chat_id: chat.id, sender: 'team', body: text, sent_by: name, status: 'sending', sent_at: at })
  if (error?.code === '23505') return Response.json({ success: true })
  if (error) return wrong('The message was not sent. Please try again.', 503)

  const result = await sendChatText(chat, text)
  if ('error' in result) await db.from('chat_messages').update({ status: 'failed', error: result.error }).eq('id', body.id)
  else {
    const done = () => db.from('chat_messages').update({ status: 'sent', external_id: result.id }).eq('id', body.id)
    // Facebook also tells us about our own message. When that was faster, its copy goes away.
    if ((await done()).error?.code === '23505') { await db.from('chat_messages').delete().eq('external_id', result.id); await done() }
    await db.from('chats').update({ last_message_at: at, last_text: text.replace(/\s+/g, ' ').slice(0, 200), last_from: 'team' }).eq('id', chat.id).lte('last_message_at', at)
  }
  return Response.json('error' in result ? { success: false, error: result.error } : { success: true })
}

export async function PATCH(request: Request) {
  const member = await getTeamMember()
  if (!member) return wrong('Team access required', 403)
  if (!isTrustedMutationOrigin(request)) return wrong('Untrusted request origin', 403)
  const body = await request.json().catch(() => null)
  const chat = await find(body?.id).catch(() => undefined)
  if (chat === undefined) return wrong('The change was not saved. Please try again.', 503)
  if (!chat) return wrong('This chat was erased.', 404)
  const db = createAdminClient(), me = member.user.id, mayChange = !chat.assigned_to || chat.assigned_to === me || member.admin
  const save = async (change: Record<string, unknown>) => {
    // Only when nobody else took the chat meanwhile.
    const query = db.from('chats').update(change).eq('id', chat.id)
    const { data, error } = await (chat.assigned_to ? query.eq('assigned_to', chat.assigned_to) : query.is('assigned_to', null)).select('id')
    return error ? wrong('The change was not saved. Please try again.', 503) : data.length ? null : wrong('Somebody else has just taken this chat.', 409)
  }
  let problem: Response | null = null
  switch (body.action) {
    case 'seen': { const { error } = await db.from('chats').update({ seen_at: new Date().toISOString() }).eq('id', chat.id); if (error) problem = wrong('Not saved', 503); break }
    case 'take': {
      if (chat.assigned_to === me) break
      // The screen can be old: taking over needs the name that the person saw.
      if ((chat.assigned_to || '') !== (body.from || '')) return wrong(chat.assigned_to ? `${chat.assigned_name} has just taken this chat.` : 'This chat has changed. Please look at it again.', 409)
      const name = await nameOf(member)
      problem = await save({ assigned_to: me, assigned_name: name, status: 'open' })
      if (!problem && chat.assigned_to) await note(chat.id, `${name} took over this chat from ${chat.assigned_name}`)
      break
    }
    case 'release': if (!mayChange) return wrong(`${chat.assigned_name} answers this chat.`, 409); problem = await save({ assigned_to: null, assigned_name: '' }); break
    case 'done': if (!mayChange) return wrong(`${chat.assigned_name} answers this chat.`, 409); problem = await save({ status: 'done' }); break
    case 'reopen': problem = await save({ status: 'open' }); break
    default: return wrong('Unknown action.')
  }
  return problem || Response.json({ success: true })
}
