import { createHmac, timingSafeEqual } from 'node:crypto'

// Official WhatsApp Cloud API helpers. All values come from Vercel environment variables.
export const waConfig = {
  token: process.env.WHATSAPP_TOKEN || '',
  phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  wabaId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
  version: process.env.WHATSAPP_API_VERSION || 'v23.0',
  templateAlert: process.env.WHATSAPP_TEMPLATE_ALERT || 'order_alert_accept',
  templateTaken: process.env.WHATSAPP_TEMPLATE_TAKEN || 'order_taken_notice',
  templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
  verifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '',
  appSecret: process.env.META_APP_SECRET || '',
}

export function isWhatsAppConfigured() {
  return Boolean(waConfig.token && waConfig.phoneNumberId)
}

export type Staff = { phone: string; name: string }

export function getStaff(): Staff[] {
  const phones = (process.env.STAFF_WHATSAPP_NUMBERS || '').split(',').map((value) => value.replace(/\D/g, '')).filter(Boolean)
  const names = (process.env.STAFF_NAMES || '').split(',').map((value) => value.trim())
  return phones.map((phone, index) => ({ phone, name: names[index] || `Staff ${index + 1}` }))
}

export function staffName(phone: string) {
  const digits = phone.replace(/\D/g, '')
  return getStaff().find((staff) => staff.phone === digits)?.name || `+${digits}`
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
  const response = await fetch(`https://graph.facebook.com/${waConfig.version}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${waConfig.token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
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

export type AlertOrder = { orderNumber: string; customerName: string; customerPhone: string; location: string; itemsText: string; total: string }

export function sendOrderAlert(to: string, order: AlertOrder) {
  return sendMessage(to, {
    type: 'template',
    template: {
      name: waConfig.templateAlert,
      language: { code: waConfig.templateLang },
      components: [
        { type: 'body', parameters: [order.orderNumber, order.customerName, order.customerPhone, order.location, order.itemsText, order.total].map((text) => ({ type: 'text', text: clean(text, 900) })) },
        { type: 'button', sub_type: 'quick_reply', index: '0', parameters: [{ type: 'payload', payload: `ACCEPT:${order.orderNumber}` }] },
      ],
    },
  })
}

export function sendTakenNotice(to: string, orderNumber: string, takenBy: string) {
  return sendMessage(to, {
    type: 'template',
    template: {
      name: waConfig.templateTaken,
      language: { code: waConfig.templateLang },
      components: [{ type: 'body', parameters: [orderNumber, takenBy].map((text) => ({ type: 'text', text: clean(text, 100) })) }],
    },
  })
}

// Free-form text: only delivered inside the 24-hour window, which a button tap opens.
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
