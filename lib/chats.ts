import { type Chat, type ChatChannel, type ChatMessage } from '@/lib/chat-types'
import { createAdminClient } from '@/lib/supabase/server'

// One inbox for WhatsApp, Facebook and Instagram. Meta sends every message to our webhooks, and the team answers in Admin -> Social media.
// All values come from the Vercel environment variables. A platform without its values is only shown as "not connected".
const env = (name: string) => (process.env[name] || '').trim()
const VERSION = () => env('WHATSAPP_API_VERSION') || 'v23.0'
/** On localhost a stand-in answers instead of Meta (META_GRAPH_URL). Never in production. */
const graphUrl = () => (process.env.NODE_ENV === 'development' && env('META_GRAPH_URL')) || 'https://graph.facebook.com'

/** The number customers write to. It is not the number that sends the order alerts to the team. */
const shopNumberId = () => env('WHATSAPP_CHAT_PHONE_NUMBER_ID')
export const chatsReady = (): Record<ChatChannel, boolean> => ({
  whatsapp: Boolean(shopNumberId() && env('WHATSAPP_TOKEN')),
  facebook: Boolean(env('META_PAGE_TOKEN')),
  instagram: Boolean(env('META_PAGE_TOKEN') && env('META_INSTAGRAM_ID')),
})

type Media = { id?: string; url?: string; name?: string }
export type ChatEvent =
  | { do: 'message'; channel: ChatChannel; contact: string; phone: string; name: string; fromTeam: boolean; id: string; at: string; kind: ChatMessage['kind']; body: string; media: Media | null }
  | { do: 'erase'; id: string }
  | { do: 'edit'; id: string; body: string }
  | { do: 'status'; id: string; status: 'delivered' | 'read' | 'failed'; error: string }

/* eslint-disable @typescript-eslint/no-explicit-any -- what Meta sends is checked field by field */
const list = (value: any): any[] => (Array.isArray(value) ? value : [])
const word = (value: any, max = 200) => (typeof value === 'string' ? value.slice(0, max) : '')
/** Seconds (WhatsApp) or milliseconds (Facebook, Instagram). A time in the future would block the list, so it becomes now. */
const when = (value: any) => { const n = Number(value), ms = n > 1e11 ? n : n * 1000; return new Date(ms > 1e11 && ms < Date.now() ? ms : Date.now()).toISOString() }

function readWhatsApp(message: any): Pick<Extract<ChatEvent, { do: 'message' }>, 'kind' | 'body' | 'media'> | null {
  const part = message?.[message?.type] || {}, plain = (body: string) => ({ kind: 'text' as const, body: body.slice(0, 8000), media: null })
  switch (message?.type) {
    case 'text': return plain(word(part.body, 8000))
    case 'image': case 'sticker': return { kind: 'image', body: word(part.caption, 4000), media: { id: word(part.id) } }
    case 'video': return { kind: 'video', body: word(part.caption, 4000), media: { id: word(part.id) } }
    case 'audio': return { kind: 'audio', body: '', media: { id: word(part.id) } }
    case 'document': return { kind: 'file', body: word(part.caption, 4000), media: { id: word(part.id), name: word(part.filename, 120) } }
    case 'location': return plain(`Location: ${[part.name, part.address].filter(Boolean).join(', ')} https://www.google.com/maps?q=${Number(part.latitude)},${Number(part.longitude)}`)
    case 'button': return plain(word(part.text, 1000))
    case 'interactive': return plain(word(part.button_reply?.title || part.list_reply?.title, 1000))
    case 'contacts': return plain(`Contact: ${list(message.contacts).map((one) => `${one?.name?.formatted_name || ''} ${list(one?.phones).map((phone) => phone?.phone).join(', ')}`).join('; ')}`)
    case 'reaction': case 'system': return null
    default: return { kind: 'other', body: '', media: null }
  }
}

/** What Meta sent about WhatsApp, but only for the number that customers write to. */
function readWhatsAppBody(body: any): ChatEvent[] {
  const events: ChatEvent[] = []
  for (const change of list(body?.entry).flatMap((entry) => list(entry?.changes))) {
    const value = change?.value
    if (!shopNumberId() || value?.metadata?.phone_number_id !== shopNumberId()) continue
    const incoming = change.field === 'messages', echo = change.field === 'smb_message_echoes' // written on the phone of the shop
    if (!incoming && !echo) continue
    for (const message of list(echo ? value.message_echoes : value.messages)) {
      if (!message?.id) continue
      if (message.type === 'revoke') { events.push({ do: 'erase', id: word(message.revoke?.original_message_id) }); continue }
      if (message.type === 'edit') { const now = readWhatsApp(message.edit?.message); if (now) events.push({ do: 'edit', id: word(message.edit?.original_message_id), body: now.body }); continue }
      const what = readWhatsApp(message); if (!what) continue
      // A customer with a WhatsApp user name can hide the phone number. The other sign is always there.
      const phone = word(echo ? message.to : message.from, 15).replace(/\D/g, ''), sign = word(echo ? message.to_user_id : message.from_user_id, 160)
      if (!phone && !sign) continue
      const person = list(value.contacts).find((one) => (sign && one?.user_id === sign) || (phone && one?.wa_id === phone))
      events.push({ do: 'message', channel: 'whatsapp', contact: sign || phone, phone, name: word(person?.profile?.name || person?.profile?.username, 120), fromTeam: echo, id: word(message.id, 500), at: when(message.timestamp), ...what })
    }
    for (const status of list(value.statuses)) if (status?.id && ['delivered', 'read', 'failed'].includes(status.status)) {
      events.push({ do: 'status', id: word(status.id, 500), status: status.status, error: status.status === 'failed' ? explain(list(status.errors)[0]) : '' })
    }
  }
  return events
}

/** What Meta sent about the Facebook page or the Instagram account. */
function readPageBody(body: any): ChatEvent[] {
  const channel: ChatChannel = body.object === 'instagram' ? 'instagram' : 'facebook'
  const events: ChatEvent[] = []
  for (const item of list(body.entry).flatMap((entry) => list(entry?.messaging))) {
    const message = item?.message, tap = item?.postback
    if (tap?.mid && tap.title) { events.push({ do: 'message', channel, contact: word(item.sender?.id, 160), phone: '', name: '', fromTeam: false, id: word(tap.mid, 500), at: when(item.timestamp), kind: 'text', body: word(tap.title, 1000), media: null }); continue }
    if (!message?.mid) continue
    const id = word(message.mid, 500)
    if (message.is_deleted) { events.push({ do: 'erase', id }); continue }
    const fromTeam = message.is_echo === true, contact = word(fromTeam ? item.recipient?.id : item.sender?.id, 160)
    if (!contact) continue
    const base = { do: 'message' as const, channel, contact, phone: '', name: '', fromTeam, at: when(item.timestamp) }
    const files = list(message.attachments), text = word(message.text, 8000)
    if (text || !files.length) events.push({ ...base, id, kind: text ? 'text' : 'other', body: text, media: null })
    files.forEach((file, index) => {
      const url = word(file?.payload?.url, 4000), kind = ({ image: 'image', sticker: 'image', audio: 'audio', video: 'video', file: 'file' } as const)[file?.type as 'image']
      if (file?.type === 'fallback' && text) return // only the preview of a link that is in the text
      events.push({ ...base, id: text || index ? `${id}#${index}` : id, kind: kind && url ? kind : 'other', body: kind ? '' : word(file?.payload?.title || file?.title, 300), media: kind && url ? { url } : null })
    })
  }
  return events
}

export function readMetaBody(body: any): ChatEvent[] {
  if (body?.object === 'whatsapp_business_account') return readWhatsAppBody(body)
  return body?.object === 'page' || body?.object === 'instagram' ? readPageBody(body) : []
}

const SHORT: Partial<Record<ChatMessage['kind'], string>> = { image: 'Photo', audio: 'Voice message', video: 'Video', file: 'File', other: 'Message that only the app can show' }
const shortText = (kind: ChatMessage['kind'], body: string) => (body || SHORT[kind] || '').replace(/\s+/g, ' ').slice(0, 200)
const must = <T extends { error: { code?: string } | null }>(answer: T) => { if (answer.error) throw new Error(`chats ${answer.error.code || 'database'}`); return answer }

/**
 * Saves what came from Meta. It throws when the database does not answer, so that Meta sends it again later.
 * The same message twice is no problem. Returns the chats that have no name yet.
 */
export async function saveChatEvents(events: ChatEvent[]) {
  const db = createAdminClient(), nameless = new Map<string, { id: string; channel: ChatChannel; contact: string }>()
  for (const event of events) {
    if (event.do === 'erase') { if (event.id) must(await db.from('chat_messages').update({ kind: 'deleted', body: '', media: null }).in('external_id', [event.id, `${event.id}#0`])); continue }
    if (event.do === 'edit') { must(await db.from('chat_messages').update({ body: event.body }).eq('external_id', event.id)); continue }
    if (event.do === 'status') {
      // They can come in the wrong order: "read" never becomes "delivered" again.
      const before = event.status === 'delivered' ? ['sending', 'sent'] : ['sending', 'sent', 'delivered']
      must(await db.from('chat_messages').update({ status: event.status, error: event.error }).eq('external_id', event.id).in('status', before)); continue
    }
    const key = { channel: event.channel, contact_id: event.contact }
    must(await db.from('chats').upsert(key, { onConflict: 'channel,contact_id', ignoreDuplicates: true }))
    const { data: chat } = must(await db.from('chats').select('id,contact_name,contact_phone').match(key).single())
    const saved = await db.from('chat_messages').insert({ chat_id: chat!.id, sender: event.fromTeam ? 'team' : 'customer', external_id: event.id, kind: event.kind, body: event.body, media: event.media, sent_by: '', status: event.fromTeam ? 'sent' : '', sent_at: event.at })
    if (saved.error && saved.error.code !== '23505') must(saved)
    // Also after a message that was there already: the first try may have stopped half way.
    const person = { ...(event.name && event.name !== chat!.contact_name ? { contact_name: event.name } : {}), ...(event.phone && event.phone !== chat!.contact_phone ? { contact_phone: event.phone } : {}) }
    if (Object.keys(person).length) must(await db.from('chats').update(person).eq('id', chat!.id))
    if (!event.fromTeam) {
      // A finished chat opens again, for anybody of the team.
      must(await db.from('chats').update({ status: 'open', assigned_to: null, assigned_name: '' }).eq('id', chat!.id).eq('status', 'done').lt('last_message_at', event.at))
      must(await db.from('chats').update({ last_customer_at: event.at }).eq('id', chat!.id).lt('last_customer_at', event.at))
    }
    must(await db.from('chats').update({ last_message_at: event.at, last_text: shortText(event.kind, event.body), last_from: event.fromTeam ? 'team' : 'customer' }).eq('id', chat!.id).lte('last_message_at', event.at))
    if (event.channel !== 'whatsapp' && !chat!.contact_name) nameless.set(chat!.id, { id: chat!.id, channel: event.channel, contact: event.contact })
  }
  return [...nameless.values()]
}

/** Facebook and Instagram send no name with a message. Without the right from Meta the chat stays "Facebook customer". */
export async function findNames(chats: { id: string; channel: ChatChannel; contact: string }[]) {
  for (const { id, channel, contact } of chats) {
    const { ok, data } = await callMeta(`${encodeURIComponent(contact)}?fields=${channel === 'instagram' ? 'name,username' : 'first_name,last_name'}`, env('META_PAGE_TOKEN'))
    const name = word(data?.name || data?.username || [data?.first_name, data?.last_name].filter(Boolean).join(' '), 120)
    if (ok && name) await createAdminClient().from('chats').update({ contact_name: name }).eq('id', id)
  }
}

async function callMeta(path: string, token: string, body?: unknown): Promise<{ ok: boolean; data: any; reached: boolean }> {
  try {
    const response = await fetch(`${graphUrl()}/${VERSION()}/${path}`, {
      method: body ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(12_000),
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined,
    })
    return { ok: response.ok, data: await response.json().catch(() => ({})), reached: true }
  } catch { return { ok: false, data: {}, reached: false } }
}

function explain(error: any): string {
  const code = Number(error?.code), sub = Number(error?.error_subcode)
  if (code === 131047 || [2534022, 2018278, 2018065].includes(sub)) return 'More than 24 hours since the last message of the customer. Please call them, or wait until they write again.'
  if (code === 131042) return 'The free answers of this month are used up. Answer on the WhatsApp app of the shop, or add a payment method at Meta.'
  if (code === 190) return 'The connection to Meta has ended. An admin has to make a new key.'
  if (code === 131026 || [2018108, 2534014].includes(sub)) return 'This customer cannot get messages right now.'
  if ([4, 613, 130429, 131056].includes(code)) return 'Too many messages in a short time. Please wait a minute.'
  if (code === 10 || code === 200) return 'Meta does not allow this message yet. An admin has to check the permissions of the app.'
  return 'Meta did not accept the message. Please try again.'
}

/** Sends one answer to the customer on the platform where they wrote. */
export async function sendChatText(chat: Pick<Chat, 'channel' | 'contact_id' | 'contact_phone'>, text: string): Promise<{ id: string } | { error: string }> {
  if (!chatsReady()[chat.channel]) return { error: 'This platform is not connected yet.' }
  const { ok, data, reached } = chat.channel === 'whatsapp'
    ? await callMeta(`${shopNumberId()}/messages`, env('WHATSAPP_TOKEN'), { messaging_product: 'whatsapp', recipient_type: 'individual', ...(chat.contact_phone ? { to: chat.contact_phone } : { recipient: chat.contact_id }), type: 'text', text: { preview_url: false, body: text } })
    : await callMeta('me/messages', env('META_PAGE_TOKEN'), { recipient: { id: chat.contact_id }, ...(chat.channel === 'facebook' ? { messaging_type: 'RESPONSE' } : {}), message: { text } })
  const id = data?.messages?.[0]?.id || data?.message_id
  if (ok && id) return { id: String(id) }
  if (!reached) return { error: 'Meta did not answer. The message may have arrived: look in the app before you send it again.' }
  console.error('Chat answer refused', chat.channel, data?.error?.code, data?.error?.error_subcode)
  return { error: explain(data?.error) }
}

const PHOTO_HOSTS = /(^|\.)(fbsbx\.com|fbcdn\.net|cdninstagram\.com|facebook\.com|whatsapp\.net)$/
/** A photo, voice message or file of a customer, straight from Meta. The website keeps no copy. */
export async function openChatMedia(media: Media): Promise<Response | null> {
  let address = media.url || ''
  if (media.id) address = word((await callMeta(encodeURIComponent(media.id), env('WHATSAPP_TOKEN'))).data?.url, 4000)
  try {
    const url = new URL(address), local = graphUrl().startsWith('http://localhost') && url.origin === graphUrl().split('/').slice(0, 3).join('/')
    // The key goes only to Meta itself.
    if (!local && (url.protocol !== 'https:' || !PHOTO_HOSTS.test(url.hostname))) return null
    const answer = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(25_000), headers: media.id ? { Authorization: `Bearer ${env('WHATSAPP_TOKEN')}` } : {} })
    return answer.ok && answer.body ? answer : null
  } catch { return null }
}
