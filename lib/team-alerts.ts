import { randomUUID } from 'node:crypto'
import { sendMail, sendShopMail, toTeam } from '@/lib/mail'
import { readFile, saveFile } from '@/lib/photo-store'
import { peopleWithPhone, sendToPhones, SUPER_ADMIN, type PhoneMessage } from '@/lib/push'
import { siteConfig } from '@/lib/site-config'
import { createAdminClient } from '@/lib/supabase/server'
import { hasChat, writeToGroup, type Group } from '@/lib/team-chat'

// Three ways to the team: email, a pop-up on the phone (lib/push.ts) and the team's Element group (lib/team-chat.ts).
// A head or an admin switches email and pop-ups on or off for each person, and the group for everybody at once.
//
// The email switch is for orders and camp bookings. Messages for the team, the schedule, wishes and leave always come by email.
// Somebody without email for orders still gets one when the pop-up did not reach them.
const FILE = 'settings/alerts.json'
const MOST_NOTICES = 30, NOTICE_DAYS = 30

/** `all`: for the whole MedGlow team, so everybody may read it. Otherwise only the people in `to`. */
export type Notice = { id: string; at: string; by: string; text: string; all?: boolean; to?: string[]; phone?: string[]; group?: boolean; email: string[]; failed: string[] }
/** `mailOff` and `phoneOff`: who gets no order emails and no pop-ups; a new employee has both until somebody switches them off. `group`: the one in Element. */
type Settings = { mailOff: string[]; phoneOff: string[]; group: Group | null; notices: Notice[] }
export type TeamPerson = { id: string; email: string; full_name: string; phone: string; level: string }

export async function readAlerts(): Promise<Settings> {
  const file = await readFile(FILE), data = file ? JSON.parse(await file.text()) : null
  return { mailOff: Array.isArray(data?.mailOff) ? data.mailOff : [], phoneOff: Array.isArray(data?.phoneOff) ? data.phoneOff : [], group: typeof data?.group?.id === 'string' ? data.group : null, notices: Array.isArray(data?.notices) ? data.notices : [] }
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

/** Writes in the Element group, if it is connected and switched on. Never throws. */
export async function tellGroup(message: PhoneMessage, known?: Settings) {
  if (!hasChat()) return false
  try {
    const { group } = known || await readAlerts()
    return !!group?.on && await writeToGroup(group.id, { ...message, url: siteConfig.url + message.url })
  } catch { console.error('The Element group was not reached'); return false }
}

/** A pop-up for these people, except where it is switched off. Never throws. */
export async function popUp(ids: string[], message: PhoneMessage) {
  const off = await readAlerts().then(({ phoneOff }) => phoneOff).catch(() => [] as string[])
  return sendToPhones(ids.filter((id) => !off.includes(id)), message)
}

/**
 * An order or a camp booking: pop-ups, and one message in the group. Says who still needs an email: email switched on, or the
 * pop-up did not reach them. `byMail`: everybody gets the email, except people with both switched off. The super admin reads the
 * pop-ups too, where they switched it on. They only watch, so they never count as reached. Never throws.
 */
export async function alertTeam(team: TeamPerson[], message: PhoneMessage, byMail = false) {
  let settings: Settings
  // Without the settings nobody may miss an order, so everybody gets the email.
  try { settings = await readAlerts() } catch { return { phone: [] as TeamPerson[], group: false, mail: team } }
  const { mailOff, phoneOff } = settings
  const [phones, group] = await Promise.all([sendToPhones([...team.filter((person) => !phoneOff.includes(person.id)).map((person) => person.id), SUPER_ADMIN], message), tellGroup(message, settings)])
  const mail = team.filter((person) => !mailOff.includes(person.id) || (!phoneOff.includes(person.id) && (byMail || !phones.has(person.id))))
  return { phone: team.filter((person) => phones.has(person.id)), group, mail }
}

/** Does anybody get pop-ups, or the group a message? They are easy to miss, so one reminder by email follows. */
export async function alertsInUse() {
  try {
    const [{ phoneOff, group }, phones] = await Promise.all([readAlerts(), peopleWithPhone().catch(() => new Set<string>())])
    return (hasChat() && !!group?.on) || [...phones].some((id) => id !== SUPER_ADMIN && !phoneOff.includes(id))
  } catch { return false }
}

/**
 * Tells the team about an order, each person the way that is switched on for them (one email: to the head, the others in CC).
 * When nobody can be told, or the staff database does not answer, the shop's own email gets it: an order is never lost.
 */
export async function tellTeam(mail: { subject: string; text: string; html?: string }, message: PhoneMessage, byMail = false) {
  const team = await readTeam().then((people) => people.filter((person) => person.email)).catch(() => [])
  const { phone, mail: people } = await alertTeam(team, message, byMail)
  // Nobody sees who read the group, so it does not count here.
  if (!people.length && !phone.length) return sendShopMail(mail)
  const mailed = people.length ? await sendMail({ ...toTeam(people), ...mail }) : true
  // When some have it on the phone, the team knows. Trying again would send it to them twice.
  return mailed || phone.length > 0
}

/** A colleague has it: the pop-up on the other phones changes, and the group reads it, so that nobody calls twice. Nobody gets an email for this. */
export async function pushTaken(what: string, number: string, name: string, url: string) {
  const [team, settings] = await Promise.all([readTeam(), readAlerts()])
  const message = { title: `${what} ${number} is taken`, body: `${name} accepted it.`, url, tag: number }
  await Promise.all([sendToPhones([...team.filter((person) => person.full_name !== name && !settings.phoneOff.includes(person.id)).map((person) => person.id), SUPER_ADMIN], message), tellGroup(message, settings)])
}

/** The message of a head or the super admin. `all`: for the whole team, also in the Element group. Everybody gets the email. */
export async function sendNotice(people: TeamPerson[], words: string, by: string, all: boolean): Promise<Notice> {
  const id = randomUUID().slice(0, 8), message = { title: `${by} to ${all ? 'the MedGlow team' : 'you'}`, body: words, url: '/staff/notifications', tag: `n-${id}` }
  const [phones, group, mailed] = await Promise.all([
    popUp([...people.map((person) => person.id), ...(all ? [SUPER_ADMIN] : [])], message), all ? tellGroup(message) : false,
    sendMail({ ...toTeam(people), subject: 'Message for the team - MedGlow Pharmacy', text: [words, '', by].join('\n') }),
  ])
  const names = (list: TeamPerson[]) => list.map((person) => person.full_name), phone = people.filter((person) => phones.has(person.id))
  const notice: Notice = { id, at: new Date().toISOString(), by, text: words, all, to: people.map((person) => person.id), phone: names(phone), group, email: mailed ? names(people) : [], failed: mailed ? [] : names(people.filter((person) => !phone.includes(person))) }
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
/** The marks go together with the messages, after 30 days, and so do the threads of the group. */
async function cleanOld() {
  const db = createAdminClient(), oldest = new Date(Date.now() - NOTICE_DAYS * 86_400_000).toISOString()
  for (const kind of [SEEN, 'thread:']) {
    const { data } = await db.from('whatsapp_events').select('message_id,payload').like('message_id', `${kind}%`).limit(1000)
    const old = (data || []).filter((row) => (row.payload as { at: string }).at < oldest).map((row) => row.message_id)
    if (old.length) await db.from('whatsapp_events').delete().in('message_id', old)
  }
}
