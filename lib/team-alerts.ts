import { randomUUID } from 'node:crypto'
import { sendMail, sendShopMail, toTeam } from '@/lib/mail'
import { readFile, saveFile } from '@/lib/photo-store'
import { siteConfig } from '@/lib/site-config'
import { createAdminClient } from '@/lib/supabase/server'
import { isWhatsAppConfigured, sendCard, sendTemplate, type SendResult } from '@/lib/whatsapp'

// Messages to the team come from the shop's own WhatsApp. An email goes only to those who do not get WhatsApp, or when it fails.
//
// Meta lets a business write freely for 24 hours after a person wrote to it. So each employee sends "Start alerts" to the shop's
// WhatsApp once a day, and their alerts are free (1,000 messages a month together with the answers to customers, no payment method).
// Outside the 24 hours only an approved template goes out, and Meta charges it. Without a payment method it fails and the email goes.
const FILE = 'settings/alerts.json'
const OPEN_MS = 24 * 3_600_000 - 10 * 60_000 // a little earlier than Meta, so that nothing is sent in the last minutes
const MOST_NOTICES = 30, NOTICE_DAYS = 30
export const START_WORDS = 'Start alerts'

export type Notice = { id: string; at: string; by: string; text: string; whatsapp: string[]; email: string[]; failed: string[] }
type Settings = { on: string[]; notices: Notice[] }
export type TeamPerson = { id: string; email: string; full_name: string; phone: string; level: string }

export const startLink = () => `https://wa.me/${(process.env.SHOP_WHATSAPP_NUMBER || siteConfig.phone).replace(/\D/g, '')}?text=${encodeURIComponent(START_WORDS)}`

export async function readAlerts(): Promise<Settings> {
  const file = await readFile(FILE), data = file ? JSON.parse(await file.text()) : null
  return { on: Array.isArray(data?.on) ? data.on : [], notices: Array.isArray(data?.notices) ? data.notices : [] }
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
/** An employee wrote to the shop's WhatsApp, so the 24 hours start again. */
export async function openWindow(phone: string, at: string) {
  const { error } = await createAdminClient().from('whatsapp_events').upsert({ message_id: windowKey(phone), payload: { at } }, { onConflict: 'message_id' })
  if (error) throw error
}

/** `ref` comes back from Meta when a message fails later: kind:number:employee. */
export type Alert = { title: string; facts: [string, string][]; items: string[]; note: string; accept?: string; ref: string }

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

/** Sends to everybody who wants WhatsApp, and says who still needs an email. Never throws. */
export async function alertOnWhatsApp(team: TeamPerson[], alert: Alert) {
  const none = { reached: [] as TeamPerson[], others: team, results: [] as SendResult[] }
  if (!isWhatsAppConfigured()) return none
  try {
    const { on } = await readAlerts(), wanted = team.filter((person) => person.phone && on.includes(person.id))
    if (!wanted.length) return none
    const open = await openUntil(wanted.map(({ phone }) => phone))
    const results = await Promise.all(wanted.map((person) => sendAlert(person, alert, !!open[person.phone])))
    const reached = wanted.filter((_, index) => results[index].ok)
    return { reached, others: team.filter((person) => !reached.includes(person)), results }
  } catch (error) {
    console.error('WhatsApp alerts not sent', (error as { code?: string })?.code || (error instanceof Error ? error.message : 'unknown error'))
    return none
  }
}

/** Is there anybody who gets alerts on WhatsApp? */
export async function alertsInUse() {
  if (!isWhatsAppConfigured()) return false
  return readAlerts().then(({ on }) => on.length > 0).catch(() => false)
}

/**
 * Tells the whole team: WhatsApp for those who want it, one email for all others (to the head, the others in CC).
 * When there is no employee, or the staff database does not answer, the shop's own email gets it: an order is never lost.
 */
export async function tellTeam(mail: { subject: string; text: string; html?: string }, alert?: Alert) {
  const team = await readTeam().then((people) => people.filter((person) => person.email)).catch(() => [])
  if (!team.length) return sendShopMail(mail)
  const { reached, others } = alert ? await alertOnWhatsApp(team, alert) : { reached: [], others: team }
  const mailed = others.length ? await sendMail({ ...toTeam(others), ...mail }) : true
  // When some have it on WhatsApp, the team knows. Trying again would send it to them twice.
  return mailed || reached.length > 0
}

/** The notice of a head or the super admin. */
export async function sendNotice(people: TeamPerson[], words: string, by: string): Promise<Notice> {
  const id = randomUUID().slice(0, 8)
  const { reached, others } = await alertOnWhatsApp(people, { title: 'Message for the team', facts: [], items: [], note: `${words}\n\n${by}`, ref: `n:${id}` })
  const mailed = !others.length || await sendMail({ ...toTeam(others), ...noticeMail(words, by) })
  const names = (list: TeamPerson[]) => list.map((person) => person.full_name)
  const notice: Notice = { id, at: new Date().toISOString(), by, text: words, whatsapp: names(reached), email: mailed ? names(others) : [], failed: mailed ? [] : names(others) }
  await changeAlerts((settings) => { settings.notices.unshift(notice) }).catch(() => console.error('The notice was sent, but it is not in the list'))
  return notice
}
const noticeMail = (words: string, by: string) => ({ subject: 'Message for the team - MedGlow Pharmacy', text: [words, '', by, '', 'You can get these messages on WhatsApp:', `${siteConfig.url}/staff/notifications`].join('\n') })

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
