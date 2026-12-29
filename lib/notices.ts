import { deleteFile, readFile, saveFile } from '@/lib/photo-store'
import { addDays, nepalDay, nepalTime } from '@/lib/staff-types'

// Emails go out while nobody is looking. When one fails, a small file remembers it, so that the admin page can say so.
const FILES = { timer: 'settings/timer.json', order: 'settings/order-mail.json' } as const
type Kept = { at: string; problem?: string; since?: string }
const KEEP_MS = 3 * 86_400_000

async function read(name: keyof typeof FILES): Promise<Kept | null> {
  const file = await readFile(FILES[name])
  return file ? JSON.parse(await file.text()) as Kept : null
}
const save = (name: keyof typeof FILES, kept: Kept) => saveFile(FILES[name], JSON.stringify(kept), 'application/json')

/** After every run of the timer. An email that failed yesterday is not sent today, so its warning stays for three days. */
export async function noteTimer(problem = '', now = Date.now()) {
  try {
    const before = await read('timer'), at = new Date(now).toISOString()
    const missed = before?.problem && before.since && nepalDay(Date.parse(before.since)) !== nepalDay(now) && now - Date.parse(before.since) < KEEP_MS
    await save('timer', problem ? { at, problem, since: at } : missed ? { ...before, at } : { at })
  } catch { console.error('The state of the timer could not be saved') }
}

export async function noteOrderMail(sent: boolean) {
  try {
    if (!sent) await save('order', { at: new Date().toISOString() })
    else if (await readFile(FILES.order)) await deleteFile(FILES.order)
  } catch { console.error('The state of the order email could not be saved') }
}

/** The last time one of the three weekly events should have opened the timer. */
function lastEvent(now: number) {
  for (let back = 0; back < 8; back += 1) {
    const day = addDays(nepalDay(now), -back), weekday = new Date(`${day}T00:00:00Z`).getUTCDay()
    const time = (weekday === 6 ? ['10:00'] : weekday === 5 ? ['21:00', '08:00'] : []).map((clock) => Date.parse(nepalTime(day, clock))).find((moment) => moment + 30 * 60_000 < now)
    if (time) return time
  }
  return 0
}

export type Notice = { text: string; again: boolean }

/** What the admin page has to warn about. Empty when all is well. */
export async function readNotices(now = Date.now()): Promise<Notice[]> {
  const [timer, order] = await Promise.all([read('timer'), read('order')])
  const day = (at: string) => new Date(at).toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu', weekday: 'long', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })
  const list: Notice[] = []
  if (timer?.problem && timer.since && now - Date.parse(timer.since) < KEEP_MS) {
    const today = nepalDay(Date.parse(timer.since)) === nepalDay(now)
    list.push({ text: `The weekly staff job had a problem on ${day(timer.since)}: ${timer.problem}. ${today ? 'You can try again now.' : 'Please tell the team to look at the Schedule page.'}`, again: today })
  } else if (timer && Date.parse(timer.at) < lastEvent(now)) {
    list.push({ text: `The weekly staff job did not start on ${day(new Date(lastEvent(now)).toISOString())}. Staff emails may be missing.`, again: true })
  }
  if (order && now - Date.parse(order.at) < KEEP_MS) list.push({ text: `The email about a new order could not be sent on ${day(order.at)}. The order is in Orders.`, again: false })
  return list
}
