import { campDate, campTitle, mergeCamps, type BookingStatus, type Camp, type CampRow } from '@/lib/camps'
import { siteConfig } from '@/lib/site-config'
import { createAdminClient } from '@/lib/supabase/server'
import { getStaff, isWhatsAppConfigured, sendOrderAlert, sendTakenNotice, sendText, staffName, type SendResult } from '@/lib/whatsapp'

export type CampBooking = {
  id: string
  booking_number: string
  camp_id: string
  camp_date: string | null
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

export async function getCamps(): Promise<Camp[]> {
  try {
    const { data, error } = await createAdminClient().from('camps').select('id,camp_date,camp_time,place,is_open')
    return mergeCamps(error || !data ? [] : (data as CampRow[]))
  } catch {
    return mergeCamps([])
  }
}

export function newBookingNumber() {
  const date = new Date(Date.now() + 345 * 60_000).toISOString().slice(2, 10).replace(/-/g, '') // Nepal time
  return `CAMP-${date}-${crypto.randomUUID().slice(0, 5).toUpperCase()}`
}

type Details = Pick<CampBooking, 'camp_id' | 'camp_date' | 'full_name' | 'phone' | 'age' | 'address' | 'preferred_time' | 'note'> & { booking_number: string | null }

function bookingLines(booking: Details) {
  return [
    ...(booking.booking_number ? [`Booking: ${booking.booking_number}`] : []),
    `Camp: ${campTitle(booking.camp_id)}`,
    `Date: ${campDate(booking.camp_date) || 'not set yet'}`,
    `Name: ${booking.full_name}`,
    `Age: ${booking.age}`,
    `Phone: +${booking.phone}`,
    `Address: ${booking.address}`,
    ...(booking.preferred_time ? [`Best time: ${booking.preferred_time}`] : []),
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
      itemsText: ['CAMP BOOKING', campTitle(booking.camp_id), campDate(booking.camp_date) || 'date not set', booking.preferred_time, booking.note].filter(Boolean).join(', '),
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
