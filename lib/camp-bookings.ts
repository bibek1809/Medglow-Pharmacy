import { cache } from 'react'
import { addDays, campDates, readCamps, type CampRow } from '@/lib/camp-dates'
import type { BookingStatus, Camp } from '@/lib/camps'
import { renewWithin, RETRY, secondsUntil } from '@/lib/page-life'
import { siteConfig } from '@/lib/site-config'
import { createAdminClient } from '@/lib/supabase/server'
import { alertTeam, readTeam } from '@/lib/team-alerts'

export type CampBooking = {
  id: string
  booking_number: string
  camp_id: string
  camp_title: string
  camp_date: string | null
  camp_end: string | null
  user_id: string | null
  email: string
  full_name: string
  phone: string
  age: number
  address: string
  preferred_time: string
  note: string
  status: BookingStatus
  handled_by_phone: string | null
  handled_by_name: string | null
  alert_status: string
  created_at: string
}

/** Every camp, also the ones that are over. Pages for customers leave those out. */
export const getCamps = cache(async (): Promise<Camp[]> => {
  try {
    const { data, error } = await createAdminClient().from('camps').select('*')
    if (error || !data) throw new Error('no answer')
    const camps = readCamps(data as CampRow[])
    // A camp leaves the pages on the day after its last day. The nearest camp comes first.
    const lastDays = camps.flatMap((camp) => (camp.date && !camp.past ? [camp.end || camp.date] : [])).sort()
    if (lastDays.length) await renewWithin(secondsUntil(addDays(lastDays[0], 1)))
    return camps
  } catch {
    await renewWithin(RETRY)
    return readCamps(null)
  }
})
export const getComingCamps = async () => (await getCamps()).filter((camp) => !camp.past)

export function newBookingNumber() {
  const date = new Date(Date.now() + 345 * 60_000).toISOString().slice(2, 10).replace(/-/g, '') // Nepal time
  return `CAMP-${date}-${crypto.randomUUID().slice(0, 5).toUpperCase()}`
}

type Details = Pick<CampBooking, 'camp_title' | 'camp_date' | 'camp_end' | 'full_name' | 'phone' | 'age' | 'address' | 'preferred_time' | 'note'> & { booking_number: string | null }

function bookingLines(booking: Details) {
  return [
    ...(booking.booking_number ? [`Booking: ${booking.booking_number}`] : []),
    `Camp: ${booking.camp_title}`,
    `Date: ${campDates(booking.camp_date, booking.camp_end) || 'not set yet'}`,
    `Name: ${booking.full_name}`,
    `Age: ${booking.age}`,
    `Phone: +${booking.phone}`,
    `Address: ${booking.address}`,
    ...(booking.preferred_time ? [`Time: ${booking.preferred_time}`] : []),
    ...(booking.note ? [`Note: ${booking.note}`] : []),
  ]
}

/** Opens a chat with the shop, with the booking already typed. */
export function bookingWhatsAppLink(booking: Details) {
  const message = ['Namaste MedGlow Pharmacy, I booked a camp on the website.', '', ...bookingLines(booking), '', 'Please confirm my booking.'].join('\n')
  return `https://wa.me/${(process.env.SHOP_WHATSAPP_NUMBER || siteConfig.phone).replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
}

/** A pop-up for the team and a message in its group. There is no email: every booking is in Admin -> Camps. */
export async function dispatchBookingAlerts(booking: CampBooking) {
  const { phone, group } = await alertTeam(await readTeam(), { title: `New camp booking ${booking.booking_number}`, body: `${booking.camp_title}\n${campDates(booking.camp_date, booking.camp_end) || 'Date not set'}`, url: '/admin/camps', tag: booking.booking_number })
  await createAdminClient().from('camp_bookings').update({ alert_status: phone.length || group ? 'sent' : 'not_configured' }).eq('id', booking.id)
}
