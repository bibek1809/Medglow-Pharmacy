import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { claimBooking } from '@/lib/camp-bookings'
import { readMetaBody, saveChatEvents } from '@/lib/chats'
import { claimOrder, mailAlertAgain } from '@/lib/orders'
import { changeAlerts, mailNoticeAgain, openWindow, personOf, readTeam, START_WORDS, type TeamPerson } from '@/lib/team-alerts'
import { sendText, verifySignature, waConfig } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

// Meta calls this once when you press "Verify and save" in App → WhatsApp → Configuration.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  if (params.get('hub.mode') === 'subscribe' && waConfig.verifyToken && params.get('hub.verify_token') === waConfig.verifyToken) {
    return new Response(params.get('hub.challenge') || '', { status: 200, headers: { 'Content-Type': 'text/plain' } })
  }
  return new Response('Forbidden', { status: 403 })
}

type IncomingMessage = {
  id: string
  from: string
  type: string
  timestamp?: string
  text?: { body?: string }
  button?: { payload?: string; text?: string }
  interactive?: { button_reply?: { id?: string } }
}

type Status = { id: string; status: string; biz_opaque_callback_data?: string }
type Value = { metadata?: { phone_number_id?: string }; messages?: IncomingMessage[]; statuses?: Status[] }

const payloadOf = (message: IncomingMessage) => message.type === 'button' ? message.button?.payload : message.type === 'interactive' ? message.interactive?.button_reply?.id : undefined

/** Employees who wrote to the shop. Every message starts their 24 hours again. The staff database may be away: then it is a message like any other. */
async function readStaff(messages: IncomingMessage[]) {
  const found = new Map<string, TeamPerson>()
  for (const message of messages) {
    if (!message.from || found.has(message.from)) continue
    const person = await personOf(message.from).catch(() => null)
    if (!person) continue
    found.set(message.from, person)
    const at = Number(message.timestamp) * 1000
    await openWindow(message.from, new Date(at > 1e12 && at < Date.now() ? at : Date.now()).toISOString()).catch(() => console.error('The 24 hours of an employee were not saved'))
  }
  return found
}
const isStart = (message: IncomingMessage) => message.type === 'text' && (message.text?.body || '').trim().toLowerCase().startsWith(START_WORDS.toLowerCase())

export async function POST(request: Request) {
  const raw = await request.text()
  if (!verifySignature(raw, request.headers.get('x-hub-signature-256'))) return new Response('Invalid signature', { status: 401 })
  let body: { entry?: { changes?: { value?: Value }[] }[] }
  try { body = JSON.parse(raw) } catch { return new Response('Bad request', { status: 400 }) }

  const values = (body.entry || []).flatMap((entry) => (entry.changes || []).flatMap((change) => change.value || []))
  const messages = values.flatMap((value) => value.messages || [])
  const staff = await readStaff(values.filter((value) => value.metadata?.phone_number_id === waConfig.phoneNumberId).flatMap((value) => value.messages || []))
  // "Start alerts" and the Accept button of an employee are not chats with a customer.
  const own = new Set(messages.filter((message) => payloadOf(message)?.startsWith('ACCEPT:') || (staff.has(message.from) && isStart(message))).map((message) => message.id))

  // Messages of customers to the shop's number go to Admin -> Social media. Saved before the answer: without "OK", Meta sends them again.
  try { await saveChatEvents(readMetaBody(body).filter((event) => !(event.do === 'message' && own.has(event.id)))) } catch (error) {
    console.error('Chat message not saved', error instanceof Error ? error.message : '')
    return new Response('Try again', { status: 503 })
  }

  // Reply 200 straight away; Meta retries slow webhooks. Work continues in the background.
  after(async () => {
    const db = createAdminClient()
    for (const status of values.flatMap((value) => value.statuses || [])) {
      const [kind, number, id] = (status.biz_opaque_callback_data || '').split(':')
      if (status.status !== 'failed' || !id) continue
      const { error } = await db.from('whatsapp_events').insert({ message_id: `failed:${status.id}`, payload: { kind, number } })
      if (error) continue
      const person = (await readTeam().catch(() => [])).find((one) => one.id === id)
      if (person) await (kind === 'n' ? mailNoticeAgain(number, person) : ['o', 'c'].includes(kind) ? mailAlertAgain(kind, number, person) : Promise.resolve()).catch(() => console.error('The email after a failed alert did not go out'))
    }
    for (const message of messages) {
      const person = staff.get(message.from)
      if (person && isStart(message)) {
        const { error } = await db.from('whatsapp_events').insert({ message_id: message.id, payload: message })
        if (error) continue
        const saved = await changeAlerts((settings) => { if (!settings.on.includes(person.id)) settings.on.push(person.id) }).catch(() => null)
        await sendText(message.from, saved ? `Namaste ${person.full_name.split(' ')[0]}, your alerts are on for 24 hours. Send "${START_WORDS}" again tomorrow. Each time you press Accept, the 24 hours start again.` : 'This did not work. Please send it again in a minute.')
        continue
      }
      const payload = payloadOf(message)
      if (!payload?.startsWith('ACCEPT:')) continue
      // De-duplicate: Meta can deliver the same message more than once.
      const { error } = await db.from('whatsapp_events').insert({ message_id: message.id, payload: message })
      if (error) continue
      try {
        const number = payload.slice('ACCEPT:'.length).trim()
        await (number.startsWith('CAMP-') ? claimBooking : claimOrder)(number, message.from)
      } catch (claimError) {
        console.error('Claim failed', claimError)
      }
    }
  })
  return new Response('OK', { status: 200 })
}
