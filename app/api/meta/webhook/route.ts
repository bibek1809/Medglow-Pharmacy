import { after } from 'next/server'
import { findNames, readMetaBody, saveChatEvents } from '@/lib/chats'
import { verifySignature, waConfig } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

// Messages from the Facebook page and the Instagram account. WhatsApp has its own address: /api/whatsapp/webhook.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  if (params.get('hub.mode') === 'subscribe' && waConfig.verifyToken && params.get('hub.verify_token') === waConfig.verifyToken) {
    return new Response(params.get('hub.challenge') || '', { status: 200, headers: { 'Content-Type': 'text/plain' } })
  }
  return new Response('Forbidden', { status: 403 })
}

export async function POST(request: Request) {
  const raw = await request.text()
  if (!verifySignature(raw, request.headers.get('x-hub-signature-256'))) return new Response('Invalid signature', { status: 401 })
  let body: unknown
  try { body = JSON.parse(raw) } catch { return new Response('Bad request', { status: 400 }) }
  try {
    const nameless = await saveChatEvents(readMetaBody(body))
    after(() => findNames(nameless).catch(() => undefined))
  } catch (error) {
    // Not "OK": then Meta sends the message again, and nothing of a customer is lost.
    console.error('Chat message not saved', error instanceof Error ? error.message : '')
    return new Response('Try again', { status: 503 })
  }
  return new Response('OK', { status: 200 })
}
