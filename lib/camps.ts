import { siteConfig } from '@/lib/site-config'

/** The three camps. Dates, times and open or closed are set in Admin -> Camps. */
const CAMP_INFO = [
  { id: 'blood-test', title: 'Blood Test Camp', short: 'Routine blood tests', text: 'Give a blood sample for routine tests. Our team tells you which tests, the price and whether to come with an empty stomach.' },
  { id: 'skin', title: 'Free Skin Camp', short: 'Skin check and advice', text: 'Show your skin problem and get advice on daily care. Bring the products or medicines you use now.' },
  { id: 'dental', title: 'Free Dental Camp', short: 'Check for teeth and gums', text: 'Have your teeth and gums checked and learn how to care for them at home. Children are welcome with a parent.' },
] as const

export type CampId = (typeof CAMP_INFO)[number]['id']
export type Camp = { id: CampId; title: string; short: string; text: string; date: string | null; time: string; place: string; open: boolean }
export type CampRow = { id: string; camp_date: string | null; camp_time: string; place: string; is_open: boolean }

export const BOOKING_STATUSES = [['new', 'New'], ['confirmed', 'Confirmed'], ['attended', 'Came'], ['missed', 'Did not come'], ['cancelled', 'Cancelled']] as const
export type BookingStatus = (typeof BOOKING_STATUSES)[number][0]
export const statusLabel = (status: string) => BOOKING_STATUSES.find(([value]) => value === status)?.[1] || status
export const CAMP_TIMES = ['Any time', 'Morning', 'Afternoon', 'Evening']

export const isCampId = (value: unknown): value is CampId => CAMP_INFO.some((camp) => camp.id === value)
export const campTitle = (id: string) => CAMP_INFO.find((camp) => camp.id === id)?.title || id
const nepalToday = () => new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10)

export function mergeCamps(rows: CampRow[]): Camp[] {
  return CAMP_INFO.map((info) => {
    const row = rows.find((item) => item.id === info.id)
    const date = row?.camp_date || null
    return { ...info, date, time: row?.camp_time || '', place: row?.place || siteConfig.address, open: (row?.is_open ?? true) && (!date || date >= nepalToday()) }
  })
}

export function campDate(date: string | null) {
  return date ? new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : null
}

/** One line about when the camp is, or that the date is not set yet. */
export function campWhen(camp: Camp) {
  if (!camp.open) return 'Booking is closed'
  const date = campDate(camp.date)
  return date ? [date, camp.time].filter(Boolean).join(', ') : 'Date coming soon. Book now and we will call you.'
}
