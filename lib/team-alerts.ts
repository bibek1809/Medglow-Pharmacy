import { randomUUID } from 'node:crypto'
import { sendMail, sendShopMail, toTeam } from '@/lib/mail'
import { readFile, saveFile } from '@/lib/photo-store'
import { peopleWithPhone, sendToPhones, SUPER_ADMIN, type PhoneMessage } from '@/lib/push'
import { createAdminClient } from '@/lib/supabase/server'
import { isWhatsAppConfigured, sendCard, sendTemplate, waConfig, type SendResult } from '@/lib/whatsapp'

// Three ways to the team: email, a notification on the phone (lib/push.ts) and WhatsApp from the shop's alert number. A head or
// an admin switches each of them on or off for each person. A person without email still gets one when nothing else reached them.
//
// Once switched on it stays on: nobody has to do anything each day.
// Meta lets a business write freely only for 24 hours after a person wrote to it or pressed Accept. At all other times an approved
// template goes out, and Meta charges it. Without a payment method in Meta the template fails and the email goes.
const FILE = 'settings/alerts.json'
const OPEN_MS = 24 * 3_600_000 - 10 * 60_000 // a little earlier than Meta, so that nothing is sent in the last minutes
const MOST_NOTICES = 30, NOTICE_DAYS = 30
export const START_WORDS = 'Start alerts'

/** `all`: for the whole MedGlow team, so everybody may read it. Otherwise only the people in `to`. */
export type Notice = { id: string; at: string; by: string; text: string; all?: boolean; to?: string[]; phone?: string[]; whatsapp: string[]; email: string[]; failed: string[] }
/** `on`: who gets WhatsApp. `mailOff` and `phoneOff`: who gets no email and no phone notification; a new employee has both until somebody switches them off. */
type Settings = { on: string[]; mailOff: string[]; phoneOff: string[]; notices: Notice[] }
export type TeamPerson = { id: string; email: string; full_name: string; phone: string; level: string }

export async function readAlerts(): Promise<Settings> {
  const file = await readFile(FILE), data = file ? JSON.parse(await file.text()) : null
  return { on: Array.isArray(data?.on) ? data.on : [], mailOff: Array.isArray(data?.mailOff) ? data.mailOff : [], phoneOff: Array.isArray(data?.phoneOff) ? data.phoneOff : [], notices: Array.isArray(data?.notices) ? data.notices : [] }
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
/** The employee with this mobile number, or null. */
export const personOf = async (phone: string) => { const digits = phone.replace(/\D/g, ''); return digits ? (await readTeam()).find((person) => person.phone === digits) || null : null }

const windowKey = (phone: string) => `window:${phone}`
/** Until when each number can get free messages. */
export async function openUntil(phones: string[]): Promise<Record<string, string>> {
  const wanted = phones.filter(Boolean)
  if (!wanted.length) return {}
  const { data, error } = await createAdminClient().from('whatsapp_events').select('message_id,payload').in('message_id', wanted.map(windowKey))
  if (error) throw error
  return Object.fromEntries((data || []).flatMap((row) => {
    const until = Date.parse((row.payload as { at?: string })?.at || '') + OPEN_MS
    return until > Date.now() ? [[String(row.message_id).slice(7), new Date(until).toISOString()]] : []
  }))
}
/** An employee wrote to the alert number, so the 24 hours start again. */
export async function openWindow(phone: string, at: string) {
  const { error } = await createAdminClient().from('whatsapp_events').upsert({ message_id: windowKey(phone), payload: { at } }, { onConflict: 'message_id' })
  if (error) throw error
}

/** `ref` comes back from Meta when a message fails later: kind:number:employee. `phone`: the short words on the phone. They can be read on a locked phone, so they never name the customer. */
export type Alert = { title: string; facts: [string, string][]; items: string[]; note: string; accept?: string; ref: string; phone?: PhoneMessage }

const cut = (words: string, max: number) => { const line = words.replace(/\s+/g, ' ').trim(); return line.length > max ? `${line.slice(0, max - 1)}…` : line }
/** WhatsApp takes 1,024 signs in a message with a button, so a long order says how many products are missing. */
function cardText({ title, facts, items, note }: Alert) {
  const head = [`*${cut(title, 90)}*`, ...(facts.length ? [''] : []), ...facts.filter(([, value]) => value).map(([name, value]) => `${name}: ${cut(value, 160)}`)].join('\n')
  const end = `\n\n${note}`
  let shown = '', left = items.length
  for (const item of items) {
    const line = `\n• ${cut(item, 110)}`
    if (head.length + shown.length + line.length + end.length > 960) break
    shown += line; left -= 1
  }
  return `${head}${items.length ? `\n${shown}` : ''}${left ? `\n• and ${left} more, see Orders` : ''}${end}`.slice(0, 1024)
}

async function sendAlert(person: TeamPerson, alert: Alert, open: boolean): Promise<SendResult> {
  const ref = `${alert.ref}:${person.id}`
  if (open) {
    const sent = await sendCard(person.phone, cardText(alert), alert.accept, ref)
    if (sent.ok || sent.code !== 131047) return sent
  }
  const fact = (name: string) => alert.facts.find(([key]) => key === name)?.[1] || '-'
  if (!alert.accept) return sendTemplate(person.phone, 'team_notice', [person.full_name.split(' ')[0], `${alert.title}. ${alert.facts.map(([name, value]) => `${name}: ${value}`).join(', ')} ${alert.note}`], undefined, ref)
  return sendTemplate(person.phone, 'team_order_alert', [alert.title, fact('Order'), fact('Name'), fact('Phone'), fact('Deliver to'), cut(alert.items.join(', '), 380) || '-', fact('Total')], alert.accept, ref)
}

export const isSilent = (id: string, { on, mailOff, phoneOff }: Pick<Settings, 'on' | 'mailOff' | 'phoneOff'>) => !on.includes(id) && mailOff.includes(id) && phoneOff.includes(id)

/**
 * Sends to the phones and on WhatsApp, and says who still needs an email: email switched on, or nothing else reached them.
 * `byMail`: everybody gets the email, except people with everything switched off. `toSuper`: the super admin reads it too, where they
 * switched it on. They only watch, so they never count as reached. Never throws.
 */
export async function alertTeam(team: TeamPerson[], alert?: Alert, byMail = false, toSuper = true) {
  const nobody = { phone: [] as TeamPerson[], whatsapp: [] as TeamPerson[], results: [] as SendResult[] }
  let settings: Settings
  // Without the settings nobody may miss an order, so everybody gets the email.
  try { settings = await readAlerts() } catch { return { ...nobody, mail: team } }
  const { on, mailOff, phoneOff } = settings
  const [phones, chat] = await Promise.all([
    alert?.phone ? sendToPhones([...team.filter((person) => !phoneOff.includes(person.id)).map((person) => person.id), ...(toSuper ? [SUPER_ADMIN] : [])], alert.phone) : new Set<string>(),
    alert && !byMail ? sendOnWhatsApp(team.filter((person) => on.includes(person.id)), alert) : { reached: nobody.whatsapp, results: nobody.results },
  ])
  const phone = team.filter((person) => phones.has(person.id))
  const mail = team.filter((person) => !isSilent(person.id, settings) && (byMail || !mailOff.includes(person.id) || (!phones.has(person.id) && !chat.reached.includes(person))))
  return { phone, whatsapp: chat.reached, results: chat.results, mail }
}

async function sendOnWhatsApp(people: TeamPerson[], alert: Alert) {
  let reached: TeamPerson[] = [], results: SendResult[] = []
  if (isWhatsAppConfigured()) {
    try {
      const wanted = people.filter((person) => person.phone && person.phone !== waConfig.alertNumber) // a number cannot write to itself
      const open = await openUntil(wanted.map(({ phone }) => phone))
      results = await Promise.all(wanted.map((person) => sendAlert(person, alert, !!open[person.phone])))
      reached = wanted.filter((_, index) => results[index].ok)
    } catch (error) {
      console.error('WhatsApp alerts not sent', (error as { code?: string })?.code || (error instanceof Error ? error.message : 'unknown error'))
    }
  }
  return { reached, results }
}
/** Has this person only WhatsApp? Then a message that failed later comes by email. With email or a phone switched on they have it already. */
export async function onlyWhatsApp(person: TeamPerson) {
  const { mailOff, phoneOff } = await readAlerts()
  return mailOff.includes(person.id) && (phoneOff.includes(person.id) || !(await peopleWithPhone()).has(person.id))
}

/** Is there anybody who gets alerts on the phone or on WhatsApp? They are easy to miss, so one reminder by email follows. */
export async function alertsInUse() {
  try {
    const [{ on, phoneOff }, phones] = await Promise.all([readAlerts(), peopleWithPhone().catch(() => new Set<string>())])
    return (isWhatsAppConfigured() && on.length > 0) || [...phones].some((id) => id !== SUPER_ADMIN && !phoneOff.includes(id))
  } catch { return false }
}

/**
 * Tells the team, each person the way that is switched on for them (one email: to the head, the others in CC).
 * When nobody can be told, or the staff database does not answer, the shop's own email gets it: an order is never lost.
 */
export async function tellTeam(mail: { subject: string; text: string; html?: string }, alert?: Alert, byMail = false) {
  const team = await readTeam().then((people) => people.filter((person) => person.email)).catch(() => [])
  const { phone, whatsapp, mail: people } = await alertTeam(team, alert, byMail), reached = phone.length + whatsapp.length
  if (!people.length && !reached) return sendShopMail(mail)
  const mailed = people.length ? await sendMail({ ...toTeam(people), ...mail }) : true
  // When some have it on the phone, the team knows. Trying again would send it to them twice.
  return mailed || reached > 0
}

/** A colleague has it: the notification on the other phones changes, so that nobody calls twice. Nobody gets an email for this. */
export async function pushTaken(what: string, number: string, name: string, url: string) {
  const [team, { phoneOff }] = await Promise.all([readTeam(), readAlerts()])
  await sendToPhones([...team.filter((person) => person.full_name !== name && !phoneOff.includes(person.id)).map((person) => person.id), SUPER_ADMIN], { title: `${what} ${number} is taken`, body: `${name} accepted it.`, url, tag: number })
}

/** The notice of a head or the super admin. `all`: in the group of the whole team. */
export async function sendNotice(people: TeamPerson[], words: string, by: string, all: boolean): Promise<Notice> {
  const id = randomUUID().slice(0, 8)
  const { phone, whatsapp, mail } = await alertTeam(people, { title: 'Message for the team', facts: [], items: [], note: `${words}\n\n${by}`, ref: `n:${id}`, phone: { title: `${by} to ${all ? 'the MedGlow team' : 'you'}`, body: words, url: '/staff/notifications', tag: `n-${id}` } }, false, all)
  const mailed = !mail.length || await sendMail({ ...toTeam(mail), ...noticeMail(words, by) })
  const names = (list: TeamPerson[]) => list.map((person) => person.full_name)
  const notice: Notice = { id, at: new Date().toISOString(), by, text: words, all, to: people.map((person) => person.id), phone: names(phone), whatsapp: names(whatsapp), email: mailed ? names(mail) : [], failed: mailed ? [] : names(mail.filter((person) => !phone.includes(person) && !whatsapp.includes(person))) }
  await cleanSeen()
  await changeAlerts((settings) => { settings.notices.unshift(notice) }).catch(() => console.error('The notice was sent, but it is not in the list'))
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
async function cleanSeen() {
  const db = createAdminClient(), oldest = new Date(Date.now() - NOTICE_DAYS * 86_400_000).toISOString()
  const { data } = await db.from('whatsapp_events').select('message_id,payload').like('message_id', `${SEEN}%`).limit(1000)
  const old = (data || []).filter((row) => (row.payload as { at: string }).at < oldest).map((row) => row.message_id)
  if (old.length) await db.from('whatsapp_events').delete().in('message_id', old)
}

const noticeMail = (words: string, by: string) => ({ subject: 'Message for the team - MedGlow Pharmacy', text: [words, '', by].join('\n') })

/** Meta said later that a notice did not arrive: this person gets the email. */
export async function mailNoticeAgain(id: string, person: TeamPerson) {
  const notice = (await readAlerts()).notices.find((one) => one.id === id)
  if (!notice) return
  if (!await sendMail({ to: [person.email], ...noticeMail(notice.text, notice.by) })) return
  await changeAlerts((settings) => {
    const one = settings.notices.find((row) => row.id === id); if (!one) return
    one.whatsapp = one.whatsapp.filter((name) => name !== person.full_name); one.email = [...new Set([...one.email, person.full_name])]
  })
}
