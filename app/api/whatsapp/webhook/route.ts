import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { claimBooking } from '@/lib/camp-bookings'
import { readMetaBody, saveChatEvents } from '@/lib/chats'
import { claimOrder } from '@/lib/orders'
import { verifySignature, waConfig } from '@/lib/whatsapp'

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
  button?: { payload?: string; text?: string }
  interactive?: { button_reply?: { id?: string } }
}

export async function POST(request: Request) {
  const raw = await request.text()
  if (!verifySignature(raw, request.headers.get('x-hub-signature-256'))) return new Response('Invalid signature', { status: 401 })
  let body: { entry?: { changes?: { value?: { messages?: IncomingMessage[] } }[] }[] }
  try { body = JSON.parse(raw) } catch { return new Response('Bad request', { status: 400 }) }

  const messages = (body.entry || []).flatMap((entry) => (entry.changes || []).flatMap((change) => change.value?.messages || []))

  // Messages of customers to the shop's number go to Admin -> Social media. Saved before the answer: without "OK", Meta sends them again.
  try { await saveChatEvents(readMetaBody(body)) } catch (error) {
    console.error('Chat message not saved', error instanceof Error ? error.message : '')
    return new Response('Try again', { status: 503 })
  }

  // Reply 200 straight away; Meta retries slow webhooks. Work continues in the background.
  after(async () => {
    const db = createAdminClient()
    for (const message of messages) {
      const payload = message.type === 'button' ? message.button?.payload : message.type === 'interactive' ? message.interactive?.button_reply?.id : undefined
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
