import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

// Official WhatsApp Cloud API helpers. All values come from Vercel environment variables.
export const waConfig = {
  token: process.env.WHATSAPP_TOKEN || '',
  // The number that writes to the team. It is not the number that customers write to: Meta's id of it, and the number itself.
  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  alertNumber: (process.env.WHATSAPP_ALERT_NUMBER || '').replace(/\D/g, ''),
  wabaId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
  version: process.env.WHATSAPP_API_VERSION || 'v23.0',
  templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
  verifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '',
  appSecret: process.env.META_APP_SECRET || '',
  // Only used while the app secret is missing. Short keys and keys with other characters do not count.
  webhookKey: /^[A-Za-z0-9]{40,128}$/.test(process.env.WHATSAPP_WEBHOOK_KEY || '') ? process.env.WHATSAPP_WEBHOOK_KEY! : '',
}

export function isWhatsAppConfigured() {
  return Boolean(waConfig.token && waConfig.phoneNumberId && waConfig.alertNumber)
}

const ERROR_HINTS: Record<number, string> = {
  200: 'Meta has blocked this app or business account, so no alert can be sent. Open business.facebook.com, then Business Support Home, and developers.facebook.com, then My Apps, and follow the red message there.',
  368: 'Meta has blocked this WhatsApp account for a while because of its rules. Open business.facebook.com, then Business Support Home.',
  131031: 'Meta has locked this WhatsApp Business account. Open business.facebook.com, then Business Support Home, and ask for a review.',
  190: 'Access token expired or invalid: generate a new permanent token.',
  131042: 'Payment method missing on the WhatsApp account.',
  132001: 'Template missing or not approved yet.',
  131026: 'This number is not on WhatsApp.',
  131047: 'More than 24 hours since this person last messaged: only templates are allowed.',
  131056: 'Too many messages to this number: wait and retry.',
}

export type SendResult = { to: string; ok: boolean; id?: string; error?: string; code?: number }

async function callGraph(path: string, body?: unknown, method = 'POST') {
  const response = await fetch(`${(process.env.NODE_ENV === 'development' && process.env.META_GRAPH_URL) || 'https://graph.facebook.com'}/${waConfig.version}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${waConfig.token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store', signal: AbortSignal.timeout(12_000),
  })
  const data = await response.json().catch(() => ({}))
  return { ok: response.ok, data }
}

async function sendMessage(to: string, payload: Record<string, unknown>): Promise<SendResult> {
  if (!isWhatsAppConfigured()) return { to, ok: false, error: 'WhatsApp is not configured (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID).' }
  try {
    const { ok, data } = await callGraph(`${waConfig.phoneNumberId}/messages`, { messaging_product: 'whatsapp', recipient_type: 'individual', to, ...payload })
    if (ok) return { to, ok: true, id: data?.messages?.[0]?.id }
    const code = Number(data?.error?.code) || undefined
    return { to, ok: false, code, error: (code && ERROR_HINTS[code]) || data?.error?.message || 'WhatsApp request failed' }
  } catch {
    return { to, ok: false, error: 'Could not reach WhatsApp.' }
  }
}

function clean(value: string, max = 500) {
  // Template parameters may not contain new lines, tabs or more than 4 spaces in a row.
  return value.replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, max) || '-'
}

/** Only inside the 24 hours after this person wrote to us. `accept`: the number of the order that the button accepts. */
export function sendCard(to: string, body: string, accept: string | undefined, ref: string) {
  return sendMessage(to, {
    biz_opaque_callback_data: ref,
    ...(accept
      ? { type: 'interactive', interactive: { type: 'button', body: { text: body }, action: { buttons: [{ type: 'reply', reply: { id: `ACCEPT:${accept}`, title: 'Accept' } }] } } }
      : { type: 'text', text: { preview_url: false, body } }),
  })
}

/** Also outside the 24 hours. Meta has to approve the template first, and charges each message. The texts are in VERCEL_SETUP.md. */
export function sendTemplate(to: string, name: 'team_order_alert' | 'team_notice', words: string[], accept: string | undefined, ref: string) {
  return sendMessage(to, {
    biz_opaque_callback_data: ref, type: 'template',
    template: {
      name, language: { code: waConfig.templateLang },
      components: [
        { type: 'body', parameters: words.map((text) => ({ type: 'text', text: clean(text, 400) })) },
        ...(accept ? [{ type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `ACCEPT:${accept}` }] }] : []),
      ],
    },
  })
}

// Free-form text: only delivered inside the 24-hour window, which every message or button tap opens again.
export function sendText(to: string, body: string) {
  return sendMessage(to, { type: 'text', text: { preview_url: false, body: body.slice(0, 4000) } })
}

export function verifySignature(rawBody: string, header: string | null) {
  if (!waConfig.appSecret || !header?.startsWith('sha256=')) return false
  const expected = createHmac('sha256', waConfig.appSecret).update(rawBody, 'utf8').digest('hex')
  const given = header.slice(7)
  if (given.length !== expected.length) return false
  return timingSafeEqual(Buffer.from(given, 'hex'), Buffer.from(expected, 'hex'))
}

/**
 * Is this really from Meta? With the app secret only Meta's signature counts.
 * Without it, the address that Meta calls must carry our private key: /api/whatsapp/webhook?key=...
 */
export function isFromMeta(request: Request, rawBody: string) {
  if (waConfig.appSecret) return verifySignature(rawBody, request.headers.get('x-hub-signature-256'))
  return hasWebhookKey(request)
}

export function hasWebhookKey(request: Request) {
  if (!waConfig.webhookKey) return false
  const hash = (value: string) => createHash('sha256').update(value, 'utf8').digest()
  return timingSafeEqual(hash(new URL(request.url).searchParams.get('key') || ''), hash(waConfig.webhookKey))
}

export async function checkConnection() {
  if (!isWhatsAppConfigured()) return { ok: false, message: 'WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID is missing in Vercel.' }
  const { ok, data } = await callGraph(`${waConfig.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status`, undefined, 'GET')
  if (!ok) return { ok: false, message: ERROR_HINTS[Number(data?.error?.code)] || data?.error?.message || 'Connection failed' }
  return { ok: true, message: `Connected: ${data.display_phone_number} (${data.verified_name}), quality ${data.quality_rating || 'n/a'}` }
}

export async function subscribeApp() {
  if (!waConfig.wabaId) return { ok: false, message: 'WHATSAPP_BUSINESS_ACCOUNT_ID is missing.' }
  const { ok, data } = await callGraph(`${waConfig.wabaId}/subscribed_apps`)
  return ok ? { ok: true, message: 'App subscribed to the WhatsApp account. Button taps will now reach the website.' } : { ok: false, message: data?.error?.message || 'Subscribe failed' }
}
