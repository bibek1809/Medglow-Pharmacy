/** What the website and the admin portal share about camps. The dates are written out in lib/camp-dates.ts. */
export type CampDay = { date: string; label: string }
export type Camp = {
  id: string
  title: string
  text: string
  date: string | null
  /** The last day, only for a camp of more than one day. */
  end: string | null
  time: string
  place: string
  picture: string
  /** The switch in Admin -> Camps. Use canBook() to know whether people can book now. */
  open: boolean
  popup: boolean
  past: boolean
  /** The Nepali date with the English date in brackets, and the time. */
  when: string
  /** Every day of a camp of more than one day. */
  days: CampDay[]
}

export const BOOKING_STATUSES = [['new', 'New'], ['confirmed', 'Confirmed'], ['attended', 'Came'], ['missed', 'Did not come'], ['cancelled', 'Cancelled']] as const
export type BookingStatus = (typeof BOOKING_STATUSES)[number][0]
export const statusLabel = (status: string) => BOOKING_STATUSES.find(([value]) => value === status)?.[1] || status
const SHOP_HOURS = [7 * 60, 20 * 60] // 7 am to 8 pm, for a camp without its own hours
const SLOT = 30

/** The start and end of a camp in minutes, read from what was typed in Admin: "10 am to 4 pm", "10:30-2 pm", "10 to 4". */
function campHours(time: string): number[] {
  const found = [...time.toLowerCase().replace(/\./g, ':').matchAll(/(\d{1,2})(?::(\d{2}))?\s*(a:?m|p:?m|noon)?/g)].slice(0, 2)
  if (found.length < 2) return SHOP_HOURS
  const [start, end] = found.map(([, hour, minute, half]) => ({ hour: Number(hour), minute: Number(minute || 0), half: half?.[0] }))
  if (start.hour > 23 || end.hour > 23 || start.minute > 59 || end.minute > 59) return SHOP_HOURS
  const minutes = ({ hour, minute, half }: typeof start) => ((half === 'p' || half === 'n') && hour < 12 ? hour + 12 : half === 'a' && hour === 12 ? 0 : hour) * 60 + minute
  let from = minutes(start)
  let to = minutes(end)
  if (!start.half && end.half === 'p' && start.hour < 12 && from + 720 < to) from += 720 // "2 to 5 pm"
  if (!end.half && to <= from && end.hour < 12) to += 720 // "10 am to 4"
  return to - from >= SLOT && to <= 1440 ? [from, to] : SHOP_HOURS
}

const clock = (minutes: number) => `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${minutes % 1440 < 720 ? 'am' : 'pm'}`

/** Every half hour while the camp is open, such as "10:00 am to 10:30 am". The form shows them and the server checks them. */
export function campSlots(camp: Pick<Camp, 'time'>) {
  const [from, to] = campHours(camp.time)
  const slots: string[] = []
  for (let start = from; start + SLOT <= to; start += SLOT) slots.push(`${clock(start)} to ${clock(start + SLOT)}`)
  return slots
}

export const canBook = (camp: Camp) => camp.open && !camp.past

/** One line about when the camp is, or that the date is not set yet. */
export function campWhen(camp: Camp) {
  if (canBook(camp)) return camp.when
  return camp.date ? `${camp.when}. Booking is closed.` : 'Booking is closed'
}
