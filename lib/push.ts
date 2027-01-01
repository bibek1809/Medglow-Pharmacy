import { createCipheriv, createECDH, createHash, createHmac, createPrivateKey, generateKeyPairSync, randomBytes, sign } from 'node:crypto'
import { siteConfig } from '@/lib/site-config'
import { createAdminClient } from '@/lib/supabase/server'

// Notifications on the phones of the team, straight from this website (Web Push). They cost nothing and need no other app.
// Each phone is switched on once by its owner. Google, Apple, Mozilla or Microsoft bring the message to the phone; it is
// encrypted for that phone, so they cannot read it.
//
// Saved in the table whatsapp_events, which only the server can open: "push-keys" is the key pair of this website (made by
// itself the first time), and "push:<phone>" is one phone with the employee it belongs to.
const KEYS = 'push-keys', PHONE = 'push:'
/** The super admin is not on the staff list, but may switch on notifications too. */
export const SUPER_ADMIN = 'super-admin'
const MOST_PHONES = 5 // for one person
const LIVES_SECONDS = 4 * 3600 // a phone without internet gets the message when it is back, but not the next day

export type PhoneAddress = { endpoint: string; p256dh: string; auth: string }
export type PhoneMessage = { title: string; body: string; url: string; tag: string }
type Row = { message_id: string; payload: PhoneAddress & { person: string; at: string } }
type Keys = { public: string; private: string }

const bytes = (words: string) => Buffer.from(words, 'base64url')
const table = () => createAdminClient().from('whatsapp_events')

async function readKeys(): Promise<Keys | null> {
  const { data, error } = await table().select('payload').eq('message_id', KEYS).maybeSingle()
  if (error) throw error
  return (data?.payload as Keys | undefined) || null
}
async function keys(): Promise<Keys> {
  const saved = await readKeys()
  if (saved) return saved
  const made = generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey.export({ format: 'jwk' })
  const pair = { public: Buffer.concat([Buffer.from([4]), bytes(made.x!), bytes(made.y!)]).toString('base64url'), private: made.d! }
  const { error } = await table().insert({ message_id: KEYS, payload: pair })
  if (!error) return pair
  // Somebody else made them at the same moment: theirs count.
  const theirs = await readKeys()
  if (!theirs) throw error
  return theirs
}
export const publicKey = async () => (await keys()).public

/** Only the servers of the phone makers, so that nobody can make this website call another address. */
function isPushServer(address: string) {
  let url: URL
  try { url = new URL(address) } catch { return false }
  if (process.env.NODE_ENV === 'development' && url.protocol === 'http:' && url.hostname === 'localhost') return true
  return url.protocol === 'https:' && !url.port && !url.username && !url.password
    && /^(fcm\.googleapis\.com|[a-z0-9-]+\.google\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/.test(url.hostname)
}
export function phoneAddress(value: unknown): PhoneAddress | null {
  const sent = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null
  const endpoint = sent?.endpoint, p256dh = sent?.keys?.p256dh, auth = sent?.keys?.auth
  if (typeof endpoint !== 'string' || typeof p256dh !== 'string' || typeof auth !== 'string' || endpoint.length > 1000 || p256dh.length > 100 || auth.length > 40) return null
  const point = bytes(p256dh)
  if (point.length !== 65 || point[0] !== 4 || bytes(auth).length !== 16 || !isPushServer(endpoint)) return null
  return { endpoint, p256dh, auth }
}

const rowOf = (endpoint: string) => PHONE + createHash('sha256').update(endpoint).digest('hex').slice(0, 40)

/** A phone belongs to the person who switched it on last. */
export async function savePhone(person: string, address: PhoneAddress) {
  const { error } = await table().upsert({ message_id: rowOf(address.endpoint), payload: { ...address, person, at: new Date().toISOString() } }, { onConflict: 'message_id' })
  if (error) throw error
  const mine = (await readPhones()).filter((row) => row.payload.person === person).sort((a, b) => b.payload.at.localeCompare(a.payload.at))
  for (const row of mine.slice(MOST_PHONES)) await forget(row)
}
export async function removePhone(person: string, endpoint: string) {
  const row = (await readPhones()).find((one) => one.message_id === rowOf(endpoint) && one.payload.person === person)
  if (row) await forget(row)
}
/** All phones of somebody who left. */
export async function removePhonesOf(person: string) {
  for (const row of (await readPhones()).filter((one) => one.payload.person === person)) { const { error } = await forget(row); if (error) throw error }
}
const forget = (row: Row) => table().delete().eq('message_id', row.message_id)

async function readPhones(): Promise<Row[]> {
  const { data, error } = await table().select('message_id,payload').like('message_id', `${PHONE}%`).limit(500)
  if (error) throw error
  return (data || []) as Row[]
}
/** Who has at least one phone switched on. */
export const peopleWithPhone = async () => new Set((await readPhones()).map((row) => row.payload.person))

const mac = (key: Buffer, ...parts: Buffer[]) => createHmac('sha256', key).update(Buffer.concat(parts)).digest()
/** RFC 8291 and RFC 8188: only the phone with this address can read it. */
function encryptFor({ p256dh, auth }: Pick<PhoneAddress, 'p256dh' | 'auth'>, words: string) {
  const mine = createECDH('prime256v1')
  mine.generateKeys()
  const salt = randomBytes(16), phone = bytes(p256dh), own = mine.getPublicKey(), one = Buffer.from([1])
  const input = mac(mac(bytes(auth), mine.computeSecret(phone)), Buffer.from('WebPush: info\0'), phone, own, one)
  const start = mac(salt, input)
  const key = mac(start, Buffer.from('Content-Encoding: aes128gcm\0'), one).subarray(0, 16), nonce = mac(start, Buffer.from('Content-Encoding: nonce\0'), one).subarray(0, 12)
  const cipher = createCipheriv('aes-128-gcm', key, nonce)
  const size = Buffer.alloc(4); size.writeUInt32BE(4096)
  return Buffer.concat([salt, size, Buffer.from([own.length]), own, cipher.update(Buffer.concat([Buffer.from(words, 'utf8'), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()])
}

/** Shows the phone maker's server that the message is from this website (RFC 8292). */
function pass(endpoint: string, pair: Keys) {
  const point = bytes(pair.public), part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const key = createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: pair.private, x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') } })
  const words = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: siteConfig.url })}`
  return `vapid t=${words}.${sign('sha256', Buffer.from(words), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}, k=${pair.public}`
}

const cut = (words: string, max: number) => (words.length > max ? `${words.slice(0, max - 1)}…` : words)

/** Sends to every phone of these people. Returns the people with at least one phone that took it. Never throws. */
export async function sendToPhones(people: string[], message: PhoneMessage): Promise<Set<string>> {
  const reached = new Set<string>()
  try {
    const rows = (await readPhones()).filter((row) => people.includes(row.payload.person))
    if (!rows.length) return reached
    const pair = await keys(), words = JSON.stringify({ ...message, title: cut(message.title, 120), body: cut(message.body, 900) })
    await Promise.all(rows.map(async (row) => {
      try {
        const response = await fetch(row.payload.endpoint, {
          method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8_000), body: new Uint8Array(encryptFor(row.payload, words)),
          headers: { Authorization: pass(row.payload.endpoint, pair), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(LIVES_SECONDS), Urgency: 'high' },
        })
        if (response.ok) reached.add(row.payload.person)
        else if (response.status === 404 || response.status === 410) await forget(row) // switched off, or the website was removed from the phone
        else console.error('A phone did not take the notification', response.status)
      } catch { console.error('The server of a phone did not answer') }
    }))
  } catch (error) { console.error('Phones not reached', (error as { code?: string })?.code || 'unknown error') }
  return reached
}
