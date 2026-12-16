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
export const CAMP_TIMES = ['Any time', 'Morning', 'Afternoon', 'Evening']

export const canBook = (camp: Camp) => camp.open && !camp.past

/** One line about when the camp is, or that the date is not set yet. */
export function campWhen(camp: Camp) {
  if (canBook(camp)) return camp.when
  return camp.date ? `${camp.when}. Booking is closed.` : 'Booking is closed'
}
