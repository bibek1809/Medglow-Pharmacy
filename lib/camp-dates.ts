import type { Camp, CampDay } from '@/lib/camps'
import { adToBs, BS_MONTHS } from '@/lib/nepali-date'
import { siteConfig } from '@/lib/site-config'

/** Used when the database does not answer, so the camps page still opens. */
const USUAL_CAMPS = [
  { id: 'blood-test', title: 'Blood Test Camp', about: 'Give a blood sample for routine tests. Our team tells you which tests, the price and whether to come with an empty stomach.' },
  { id: 'skin', title: 'Free Skin Camp', about: 'Show your skin problem and get advice on daily care. Bring the products or medicines you use now.' },
  { id: 'dental', title: 'Free Dental Camp', about: 'Have your teeth and gums checked and learn how to care for them at home. Children are welcome with a parent.' },
]
export const MAX_CAMP_DAYS = 7

export type CampRow = { id: string; title?: string; about?: string; camp_date?: string | null; camp_end?: string | null; camp_time?: string; place?: string; picture?: string; is_open?: boolean; show_popup?: boolean }

export const nepalToday = () => new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10)
export const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

type Parts = { day: number; month: string; year: number }
function nepali(date: string): Parts {
  const [year, month, day] = adToBs(date).split('-').map(Number)
  return { day, month: BS_MONTHS[month - 1], year }
}
function english(date: string): Parts {
  const value = new Date(`${date}T00:00:00Z`)
  return { day: value.getUTCDate(), month: value.toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }), year: value.getUTCFullYear() }
}
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })
function span(from: Parts, to: Parts) {
  if (from.year !== to.year) return `${from.day} ${from.month} ${from.year} to ${to.day} ${to.month} ${to.year}`
  if (from.month !== to.month) return `${from.day} ${from.month} to ${to.day} ${to.month} ${to.year}`
  return `${from.day === to.day ? from.day : `${from.day} to ${to.day}`} ${to.month} ${to.year}`
}

/** "Friday, 10 Poush 2083 (25 December 2026)", or "10 to 12 Poush 2083 (25 to 27 December 2026)". */
export function campDates(date: string | null | undefined, end?: string | null) {
  if (!date) return null
  const last = end && end > date ? end : date
  const inEnglish = span(english(date), english(last))
  const start = last === date ? `${weekday(date)}, ` : ''
  try { return `${start}${span(nepali(date), nepali(last))} (${inEnglish})` } catch { return `${start}${inEnglish}` }
}

function campDays(date: string | null, end: string | null): CampDay[] {
  if (!date || !end) return []
  const days: CampDay[] = []
  for (let day = date; day <= end && days.length < MAX_CAMP_DAYS; day = addDays(day, 1)) {
    const bs = nepali(day)
    const ad = english(day)
    days.push({ date: day, label: `${bs.day} ${bs.month} (${ad.day} ${ad.month.slice(0, 3)})` })
  }
  return days
}

/** The rows of the camps table, the nearest camp first and the ones without a date last. */
export function readCamps(rows: CampRow[] | null): Camp[] {
  const today = nepalToday()
  return (rows || USUAL_CAMPS).map((row: CampRow): Camp => {
    const usual = USUAL_CAMPS.find((camp) => camp.id === row.id)
    const date = row.camp_date || null
    const end = date && row.camp_end && row.camp_end > date ? row.camp_end : null
    const dates = campDates(date, end)
    return {
      id: row.id, title: row.title || usual?.title || 'Health camp', text: row.about || (row.title ? '' : usual?.about || ''), date, end,
      time: row.camp_time || '', place: row.place || siteConfig.address, picture: row.picture || '',
      open: row.is_open ?? true, popup: row.show_popup ?? true, past: Boolean(date) && (end || date)! < today,
      when: dates ? [dates, row.camp_time].filter(Boolean).join(', ') : 'Date coming soon. Book now and we will call you.',
      days: campDays(date, end),
    }
  }).sort((a, b) => Number(a.past) - Number(b.past) || (a.date || '9999').localeCompare(b.date || '9999') || a.title.localeCompare(b.title))
}
