import { randomUUID } from 'node:crypto'
import { sendMail, sendShopMail, toTeam } from '@/lib/mail'
import { readFile, saveFile } from '@/lib/photo-store'
import { peopleWithPhone, sendToPhones, SUPER_ADMIN, type PhoneMessage } from '@/lib/push'
import { createAdminClient } from '@/lib/supabase/server'

// Two ways to the team: email, and a pop-up on the phone (lib/push.ts). A head or an admin switches both on or off for each person.
//
// The email switch is for orders and camp bookings. Messages for the team, the schedule, wishes and leave always come by email.
// Somebody without email for orders still gets one when the pop-up did not reach them.
const FILE = 'settings/alerts.json'
const MOST_NOTICES = 30, NOTICE_DAYS = 30

/** `all`: for the whole MedGlow team, so everybody may read it. Otherwise only the people in `to`. */
export type Notice = { id: string; at: string; by: string; text: string; all?: boolean; to?: string[]; phone?: string[]; email: string[]; failed: string[] }
/** `mailOff` and `phoneOff`: who gets no order emails and no pop-ups; a new employee has both until somebody switches them off. */
type Settings = { mailOff: string[]; phoneOff: string[]; notices: Notice[] }
export type TeamPerson = { id: string; email: string; full_name: string; phone: string; level: string }

export async function readAlerts(): Promise<Settings> {
  const file = await readFile(FILE), data = file ? JSON.parse(await file.text()) : null
  return { mailOff: Array.isArray(data?.mailOff) ? data.mailOff : [], phoneOff: Array.isArray(data?.phoneOff) ? data.phoneOff : [], notices: Array.isArray(data?.notices) ? data.notices : [] }
}
let queue: Promise<unknown> = Promise.resolve()
/** Changes the settings one after the other, so that two people do not undo each other. */
export function changeAlerts(change: (settings: Settings) => void): Promise<Settings> {
  const work = queue.then(async () => {
    const settings = await readAlerts()
    change(settings)
    const oldest = Date.now() - NOTICE_DAYS * 86_400_000
    settings.notices = settings.notices.filter((notice) => Date.parse(notice.at) > oldest).slice(0, MOST_NOTICES)
    await saveFile(FILE, JSON.stringify(settings), 'application/json')
    return settings
  })
  queue = work.catch(() => undefined)
  return work
}

/** Everybody who works here now. Throws when the staff database does not answer. */
export async function readTeam(): Promise<TeamPerson[]> {
  const { data, error } = await createAdminClient().from('employees').select('id,email,full_name,phone,level').eq('is_active', true).order('full_name').limit(200)
  if (error) throw error
  return (data || []) as TeamPerson[]
}

/** A pop-up for these people, except where it is switched off. Never throws. */
export async function popUp(ids: string[], message: PhoneMessage) {
  const off = await readAlerts().then(({ phoneOff }) => phoneOff).catch(() => [] as string[])
  return sendToPhones(ids.filter((id) => !off.includes(id)), message)
}

/**
 * An order or a camp booking: a pop-up. Says who still needs an email: email switched on, or the
 * pop-up did not reach them. `byMail`: everybody gets the email, except people with both switched off. The super admin reads the
 * pop-ups too, where they switched it on. They only watch, so they never count as reached. Never throws.
 */
export async function alertTeam(team: TeamPerson[], message: PhoneMessage, byMail = false) {
  let settings: Settings
  // Without the settings nobody may miss an order, so everybody gets the email.
  try { settings = await readAlerts() } catch { return { phone: [] as TeamPerson[], mail: team } }
  const { mailOff, phoneOff } = settings
  const phones = await sendToPhones([...team.filter((person) => !phoneOff.includes(person.id)).map((person) => person.id), SUPER_ADMIN], message)
  const mail = team.filter((person) => !mailOff.includes(person.id) || (!phoneOff.includes(person.id) && (byMail || !phones.has(person.id))))
  return { phone: team.filter((person) => phones.has(person.id)), mail }
}

/** Does anybody get pop-ups? They are easy to miss, so one reminder by email follows. */
export async function alertsInUse() {
  try {
    const [{ phoneOff }, phones] = await Promise.all([readAlerts(), peopleWithPhone().catch(() => new Set<string>())])
    return [...phones].some((id) => id !== SUPER_ADMIN && !phoneOff.includes(id))
  } catch { return false }
}

/**
 * Tells the team about an order, each person the way that is switched on for them (one email: to the head, the others in CC).
 * When nobody can be told, or the staff database does not answer, the shop's own email gets it: an order is never lost.
 */
export async function tellTeam(mail: { subject: string; text: string; html?: string }, message: PhoneMessage, byMail = false) {
  const team = await readTeam().then((people) => people.filter((person) => person.email)).catch(() => [])
  const { phone, mail: people } = await alertTeam(team, message, byMail)
  if (!people.length && !phone.length) return sendShopMail(mail)
  const mailed = people.length ? await sendMail({ ...toTeam(people), ...mail }) : true
  // When some have it on the phone, the team knows. Trying again would send it to them twice.
  return mailed || phone.length > 0
}

/** A colleague has it: the pop-up on the other phones changes, so that nobody calls twice. Nobody gets an email for this. */
export async function pushTaken(what: string, number: string, name: string, url: string) {
  const [team, { phoneOff }] = await Promise.all([readTeam(), readAlerts()])
  const message = { title: `${what} ${number} is taken`, body: `${name} accepted it.`, url, tag: number }
  await sendToPhones([...team.filter((person) => person.full_name !== name && !phoneOff.includes(person.id)).map((person) => person.id), SUPER_ADMIN], message)
}

/** The message of a head or the super admin. `all`: for the whole team. Everybody gets the email. */
export async function sendNotice(people: TeamPerson[], words: string, by: string, all: boolean): Promise<Notice> {
  const id = randomUUID().slice(0, 8), message = { title: `${all ? 'MedGlow टिमलाई' : 'तपाईंलाई'} सन्देश: ${by}`, body: words, url: '/staff/notifications', tag: `n-${id}` }
  const [phones, mailed] = await Promise.all([
    popUp([...people.map((person) => person.id), ...(all ? [SUPER_ADMIN] : [])], message),
    sendMail({ ...toTeam(people), subject: 'टिमका लागि सन्देश - MedGlow Pharmacy', text: [words, '', by].join('\n') }),
  ])
  const names = (list: TeamPerson[]) => list.map((person) => person.full_name), phone = people.filter((person) => phones.has(person.id))
  const notice: Notice = { id, at: new Date().toISOString(), by, text: words, all, to: people.map((person) => person.id), phone: names(phone), email: mailed ? names(people) : [], failed: mailed ? [] : names(people.filter((person) => !phone.includes(person))) }
  await cleanOld()
  await changeAlerts((settings) => { settings.notices.unshift(notice) }).catch(() => console.error('The message was sent, but it is not in the list'))
  return notice
}

const SEEN = 'seen:'
/** Who opened the message in the portal. One row for each person, so that two phones at once never undo each other. */
export async function markSeen(notices: string[], person: { id: string; full_name: string }) {
  const db = createAdminClient(), at = new Date().toISOString()
  await Promise.all(notices.map(async (id) => {
    // The first time counts, so an existing row stays (23505).
    const { error } = await db.from('whatsapp_events').insert({ message_id: `${SEEN}${id}:${person.id}`, payload: { name: person.full_name, at } })
    if (error && error.code !== '23505') throw error
  }))
}
export async function readSeen(): Promise<Record<string, { name: string; at: string }[]>> {
  const { data, error } = await createAdminClient().from('whatsapp_events').select('message_id,payload').like('message_id', `${SEEN}%`).limit(1000)
  if (error) throw error
  const seen: Record<string, { name: string; at: string }[]> = {}
  for (const row of data || []) (seen[String(row.message_id).split(':')[1]] ||= []).push(row.payload as { name: string; at: string })
  return seen
}
/** The marks go together with the messages, after 30 days. */
async function cleanOld() {
  const db = createAdminClient(), oldest = new Date(Date.now() - NOTICE_DAYS * 86_400_000).toISOString()
  const { data } = await db.from('whatsapp_events').select('message_id,payload').like('message_id', `${SEEN}%`).limit(1000)
  const old = (data || []).filter((row) => (row.payload as { at: string }).at < oldest).map((row) => row.message_id)
  if (old.length) await db.from('whatsapp_events').delete().in('message_id', old)
}
