import { cache } from 'react'
import { addDays, campDates, readCamps, type CampRow } from '@/lib/camp-dates'
import type { BookingStatus, Camp } from '@/lib/camps'
import { renewWithin, RETRY, secondsUntil } from '@/lib/page-life'
import { siteConfig } from '@/lib/site-config'
import { createAdminClient } from '@/lib/supabase/server'
import { getStaff, isWhatsAppConfigured, sendOrderAlert, sendTakenNotice, sendText, staffName, type SendResult } from '@/lib/whatsapp'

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

/** Opens a chat with the shop, with the booking already typed. This works without the WhatsApp API. */
export function bookingWhatsAppLink(booking: Details) {
  const message = ['Namaste MedGlow Pharmacy, I booked a camp on the website.', '', ...bookingLines(booking), '', 'Please confirm my booking.'].join('\n')
  return `https://wa.me/${(process.env.SHOP_WHATSAPP_NUMBER || siteConfig.phone).replace(/\D/g, '')}?text=${encodeURIComponent(message)}`
}

/** Sends the booking to every staff member with the same approved "Accept" message that orders use. */
export async function dispatchBookingAlerts(booking: CampBooking) {
  const results: SendResult[] = []
  if (isWhatsAppConfigured()) {
    const alert = {
      orderNumber: booking.booking_number,
      customerName: `${booking.full_name} (age ${booking.age})`,
      customerPhone: booking.phone,
      location: booking.address,
      itemsText: ['CAMP BOOKING', booking.camp_title, campDates(booking.camp_date, booking.camp_end) || 'date not set', booking.preferred_time, booking.note].filter(Boolean).join(', '),
      total: '0',
    }
    for (const person of getStaff()) {
      let result = await sendOrderAlert(person.phone, alert)
      if (!result.ok && !result.code) result = await sendOrderAlert(person.phone, alert) // one retry on network errors
      results.push(result)
    }
  }
  const sent = results.filter((result) => result.ok).length
  const alert_status = !results.length ? 'not_configured' : sent === results.length ? 'sent' : sent ? 'partial' : 'failed'
  await createAdminClient().from('camp_bookings').update({ alert_status }).eq('id', booking.id)
}

/** First staff member to tap "Accept" on WhatsApp confirms the booking. */
export async function claimBooking(bookingNumber: string, phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (!getStaff().some((staff) => staff.phone === digits)) return
  const db = createAdminClient()
  const name = staffName(digits)
  const { data } = await db
    .from('camp_bookings')
    .update({ status: 'confirmed', handled_by_phone: digits, handled_by_name: name, updated_at: new Date().toISOString() })
    .eq('booking_number', bookingNumber)
    .is('handled_by_phone', null)
    .eq('status', 'new')
    .select('*')
    .maybeSingle()
  if (!data) {
    const { data: existing } = await db.from('camp_bookings').select('status,handled_by_name').eq('booking_number', bookingNumber).maybeSingle()
    const reply = !existing ? 'was not found' : existing.status === 'cancelled' ? 'was cancelled' : `was already accepted${existing.handled_by_name ? ` by ${existing.handled_by_name}` : ''}`
    await sendText(digits, `Booking ${bookingNumber} ${reply}.`)
    return
  }
  const booking = data as CampBooking
  await sendText(digits, ['✅ You accepted this camp booking', '', ...bookingLines(booking), '', `Chat with the customer: https://wa.me/${booking.phone}`].join('\n'))
  await Promise.all(getStaff().filter((staff) => staff.phone !== digits).map((staff) => sendTakenNotice(staff.phone, booking.booking_number, name)))
}
