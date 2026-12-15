import { after } from 'next/server'
import { isGoogleLoginOn } from '@/lib/account'
import { bookingWhatsAppLink, dispatchBookingAlerts, getCamps, newBookingNumber, type CampBooking } from '@/lib/camp-bookings'
import { CAMP_TIMES } from '@/lib/camps'
import { normalizePhone, text } from '@/lib/form-input'
import { createAdminClient, createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } }
const MAX_PER_CAMP = 6 // one family
const fail = (error: string, status: number) => Response.json({ error }, { status, ...PRIVATE })

async function signedInUser() {
  if (!isGoogleLoginOn()) return null
  try {
    const { data, error } = await (await createClient()).auth.getUser()
    return error ? null : data.user
  } catch { return null }
}

/** The bookings of the signed-in customer. */
export async function GET() {
  const user = await signedInUser()
  if (!user) return Response.json({ bookings: [] }, PRIVATE)
  const { data, error } = await createAdminClient().from('camp_bookings').select('id,booking_number,camp_id,camp_date,full_name,status').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30)
  if (error) console.error('Camp bookings could not be read', error.code)
  return Response.json({ bookings: data || [] }, PRIVATE)
}

export async function POST(request: Request) {
  const user = await signedInUser()
  if (!user) return fail('Please sign in with Google first.', 401)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('Invalid booking.', 400)

  const camp = (await getCamps()).find((item) => item.id === body.camp)
  if (!camp) return fail('Please choose a camp.', 400)
  if (!camp.open) return fail('Booking for this camp is closed.', 409)
  const full_name = text(body.name, 80)
  const phone = normalizePhone(body.phone)
  const age = body.age === '' || body.age === null ? NaN : Number(body.age)
  const address = text(body.address, 200)
  if (full_name.length < 2) return fail('Please enter the full name.', 400)
  if (!phone) return fail('Please enter a valid Nepali mobile number (98XXXXXXXX or 97XXXXXXXX).', 400)
  if (!Number.isInteger(age) || age < 0 || age > 120) return fail('Please enter the age in years.', 400)
  if (address.length < 2) return fail('Please enter your address.', 400)
  if (body.agree !== true) return fail('Please agree that we may keep these details for the camp.', 400)

  const values = {
    camp_id: camp.id, camp_date: camp.date, user_id: user.id, email: text(user.email, 320), full_name, phone, age, address,
    preferred_time: CAMP_TIMES.includes(body.time) ? body.time : CAMP_TIMES[0], note: text(body.note, 500),
  }
  // A database problem must never lose a booking: WhatsApp still opens with all the details, just without a number.
  const sendOnly = () => Response.json({ bookingNumber: null, whatsappLink: bookingWhatsAppLink({ booking_number: null, ...values }) }, { status: 201, ...PRIVATE })

  const db = createAdminClient()
  const { count, error: countError } = await db.from('camp_bookings').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('camp_id', camp.id).in('status', ['new', 'confirmed'])
  if (countError) {
    console.error('Camp booking failed', countError.code, countError.message)
    return sendOnly()
  }
  if ((count || 0) >= MAX_PER_CAMP) return fail(`You can book up to ${MAX_PER_CAMP} people for one camp. Please message us for a bigger group.`, 409)

  let saved: CampBooking | null = null
  for (let attempt = 0; attempt < 3 && !saved; attempt += 1) {
    const { data, error } = await db.from('camp_bookings').insert({ booking_number: newBookingNumber(), ...values }).select('*').single()
    if (!error) saved = data as CampBooking
    else if (error.code === '23505' && error.message.includes('camp_bookings_once_idx')) return fail(`${full_name} is already booked for this camp.`, 409)
    else if (error.code !== '23505') {
      console.error('Camp booking failed', error.code, error.message)
      break
    }
  }
  if (!saved) return sendOnly()

  const booking = saved
  after(() => dispatchBookingAlerts(booking).catch((error) => console.error('Camp alert failed', error)))
  return Response.json({ bookingNumber: booking.booking_number, whatsappLink: bookingWhatsAppLink(booking) }, { status: 201, ...PRIVATE })
}

/** A customer cancels their own booking. */
export async function DELETE(request: Request) {
  const user = await signedInUser()
  if (!user) return fail('Please sign in with Google first.', 401)
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== 'string') return fail('Missing booking.', 400)
  const { data, error } = await createAdminClient().from('camp_bookings').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', body.id).eq('user_id', user.id).in('status', ['new', 'confirmed']).select('id')
  if (error || !data?.length) return fail('This booking could not be cancelled. Please message us.', 409)
  return Response.json({ ok: true }, PRIVATE)
}
