import { createAdminClient } from '@/lib/supabase/server'

// Messages in the team's own group in Element, an app for the free and open Matrix network (server: matrix.org).
// The shop has one account there, and the website writes with it. Two secrets in Vercel: MATRIX_USER and MATRIX_PASSWORD.
// Which group it is, is saved with the alerts (lib/team-alerts.ts).
//
// The website cannot encrypt for the phones of the team, so the server can read these messages: they never name a customer.
const user = () => (process.env.MATRIX_USER || '').trim().replace(/^@/, '').replace(/:matrix\.org$/, '')
const password = () => process.env.MATRIX_PASSWORD || ''
export const hasChat = () => /^[a-z0-9._=/+-]{1,200}$/.test(user()) && !!password()

export type Group = { id: string; name: string; on: boolean }
type Login = { user: string; token: string }
type Answer = { status: number; data: Record<string, unknown> }

const server = () => (process.env.NODE_ENV === 'development' && process.env.MATRIX_TEST_URL) || 'https://matrix-client.matrix.org'
const rows = () => createAdminClient().from('whatsapp_events') // only the server can open this table
const LOGIN = 'element-login', THREAD = 'thread:'

async function ask(method: string, path: string, token = '', body?: object): Promise<Answer> {
  try {
    const response = await fetch(`${server()}/_matrix/client/v3/${path}`, {
      method, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8_000), body: body && JSON.stringify(body),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
    return { status: response.status, data: await response.json().catch(() => ({})) }
  } catch { return { status: 0, data: {} } }
}

/** The server allows only a few logins, so the pass of the first one is kept and used again. */
async function login(again = false): Promise<Login | null> {
  if (!again) {
    const { data } = await rows().select('payload').eq('message_id', LOGIN).maybeSingle()
    const saved = data?.payload as Login | undefined
    if (saved?.user === user()) return saved
  }
  const { status, data } = await ask('POST', 'login', '', { type: 'm.login.password', identifier: { type: 'm.id.user', user: user() }, password: password(), device_id: 'MEDGLOWWEBSITE', initial_device_display_name: 'MedGlow website' })
  if (status !== 200 || typeof data.access_token !== 'string') { console.error('Element login did not work', status, data.errcode || ''); return null }
  const made = { user: user(), token: data.access_token }
  await rows().upsert({ message_id: LOGIN, payload: made }, { onConflict: 'message_id' })
  return made
}
/** Asks with the saved pass, and with a new one if somebody logged the website out. */
async function signedIn(method: string, path: string, body?: object): Promise<Answer> {
  const first = await login()
  if (!first) return { status: 401, data: {} }
  const answer = await ask(method, path, first.token, body)
  if (answer.status !== 401) return answer
  const next = await login(true)
  return next ? ask(method, path, next.token, body) : answer
}

const isRoom = (id: unknown): id is string => typeof id === 'string' && /^![^\s/?#]{1,250}$/.test(id)
/** The groups of the shop's account, or null when the login does not work. `locked`: encryption is on, so the website cannot write there properly. */
export async function readGroups(): Promise<{ id: string; name: string; locked: boolean }[] | null> {
  const { status, data } = await signedIn('GET', 'joined_rooms')
  if (status !== 200) return null
  const ids = (Array.isArray(data.joined_rooms) ? data.joined_rooms : []).filter(isRoom).slice(0, 20)
  const groups = await Promise.all(ids.map(async (id) => {
    const [name, key] = await Promise.all(['m.room.name', 'm.room.encryption'].map((state) => signedIn('GET', `rooms/${encodeURIComponent(id)}/state/${state}/`)))
    return { id, name: typeof name.data.name === 'string' ? name.data.name.slice(0, 80) : '', locked: key.status === 200 }
  }))
  return groups.filter(({ name }) => name) // a chat between two people has no name
}

const safe = (words: string) => words.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`).replace(/\n/g, '<br>')

/** Writes in the group. Messages with the same `tag` (one order) go into the thread of the first one. Never throws. */
export async function writeToGroup(room: string, { title, body, url, tag }: { title: string; body: string; url: string; tag: string }): Promise<boolean> {
  try {
    const key = `${THREAD}${tag}`
    const { data } = await rows().select('payload').eq('message_id', key).maybeSingle()
    const first = data?.payload as { room: string; event: string } | undefined, inThread = first?.room === room
    const { status, data: sent } = await signedIn('PUT', `rooms/${encodeURIComponent(room)}/send/m.room.message/${crypto.randomUUID()}`, {
      msgtype: 'm.text', body: `${title}\n${body}\n${url}`, format: 'org.matrix.custom.html',
      formatted_body: `<strong>${safe(title)}</strong><br>${safe(body)}<br><a href="${safe(url)}">Open</a>`,
      'm.mentions': { room: true }, // every phone rings, as with @room
      ...(inThread ? { 'm.relates_to': { rel_type: 'm.thread', event_id: first.event, is_falling_back: true, 'm.in_reply_to': { event_id: first.event } } } : {}),
    })
    if (status !== 200) { console.error('The Element group did not get the message', status, sent.errcode || ''); return false }
    if (!inThread) await rows().upsert({ message_id: key, payload: { room, event: String(sent.event_id), at: new Date().toISOString() } }, { onConflict: 'message_id' })
    return true
  } catch { console.error('The Element group did not get the message'); return false }
}
