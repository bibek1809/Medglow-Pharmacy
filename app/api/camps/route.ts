import { after } from 'next/server'
import { bookingWhatsAppLink, dispatchBookingAlerts, getCamps, newBookingNumber, type CampBooking } from '@/lib/camp-bookings'
import { campDates } from '@/lib/camp-dates'
import { campSlots, canBook } from '@/lib/camps'
import { getCustomer } from '@/lib/customer'
import { normalizePhone, personKey, text } from '@/lib/form-input'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } }
const MAX_PER_CAMP = 6 // one family
const MAX_A_DAY = 15 // for one account, with the cancelled ones: every booking alerts the team
const fail = (error: string, status: number) => Response.json({ error }, { status, ...PRIVATE })

const signedInUser = async () => (await getCustomer())?.user ?? null

/** The bookings of the signed-in customer. */
export async function GET() {
  const user = await signedInUser()
  if (!user) return Response.json({ bookings: [] }, PRIVATE)
  const { data, error } = await createAdminClient().from('camp_bookings').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(30)
  if (error) console.error('Camp bookings could not be read', error.code)
  const bookings = ((data || []) as CampBooking[]).map((item) => ({ id: item.id, booking_number: item.booking_number, camp_title: item.camp_title || 'Health camp', when: campDates(item.camp_date, item.camp_end) || 'Date coming soon', full_name: item.full_name, status: item.status }))
  return Response.json({ bookings }, PRIVATE)
}

export async function POST(request: Request) {
  const user = await signedInUser()
  if (!user) return fail('Please sign in with Google first.', 401)
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('Invalid booking.', 400)

  const camp = (await getCamps()).find((item) => item.id === body.camp)
  if (!camp) return fail('Please choose a camp.', 400)
  if (!canBook(camp)) return fail('Booking for this camp is closed.', 409)
  const full_name = text(body.name, 80)
  const phone = normalizePhone(body.phone)
  const age = body.age === '' || body.age === null ? NaN : Number(body.age)
  const address = text(body.address, 200)
  if (full_name.length < 2) return fail('Please enter the full name.', 400)
  if (!phone) return fail('Please enter a valid Nepali mobile number (98XXXXXXXX or 97XXXXXXXX).', 400)
  if (!Number.isInteger(age) || age < 0 || age > 120) return fail('Please enter the age in years.', 400)
  if (address.length < 2) return fail('Please enter your address.', 400)
  if (body.agree !== true) return fail('Please agree that we may keep these details for the camp.', 400)

  const day = camp.days.find((item) => item.date === body.day)
  if (camp.days.length && !day) return fail('Please choose the day you will come.', 400)
  const time = campSlots(camp).find((slot) => slot === body.time)
  if (!time) return fail('Please choose a time while the camp is open.', 400)
  const values = {
    camp_id: camp.id, camp_title: camp.title, camp_date: camp.date, camp_end: camp.end, user_id: user.id, email: text(user.email, 320), full_name, phone, age, address,
    preferred_time: day ? `${day.label}, ${time.replace(' to ', '-')}` : time, note: text(body.note, 500),
  }
  // A database problem must never lose a booking: WhatsApp still opens with all the details, just without a number.
  const sendOnly = () => Response.json({ bookingNumber: null, whatsappLink: bookingWhatsAppLink({ booking_number: null, ...values }) }, { status: 201, ...PRIVATE })

  const db = createAdminClient()
  // Everyone already booked for this camp and date, by this account or with this mobile number.
  const booked = db.from('camp_bookings').select('booking_number,full_name,age,user_id').eq('camp_id', camp.id).in('status', ['new', 'confirmed']).or(`user_id.eq.${user.id},phone.eq.${phone}`)
  const { data: people, error: readError } = await (camp.date ? booked.eq('camp_date', camp.date) : booked.is('camp_date', null))
  if (readError) {
    console.error('Camp booking failed', readError.code, readError.message)
    return sendOnly()
  }
  const firstName = (name: string) => personKey(name.split(' ')[0])
  const same = (people || []).find((person) => personKey(person.full_name) === personKey(full_name) || (person.age === age && firstName(person.full_name) === firstName(full_name)))
  // A booking that was only found by its phone number belongs to someone else: its name and number are not shown.
  if (same && same.user_id !== user.id) return fail('This person is already booked for this camp with this phone number. One person can book only once.', 409)
  if (same) return fail(`${same.full_name} is already booked for this camp. The booking number is ${same.booking_number}. One person can book only once.`, 409)
  if ((people || []).length >= MAX_PER_CAMP) return fail(`You can book up to ${MAX_PER_CAMP} people for one camp. Please message us for a bigger group.`, 409)

  const { count } = await db.from('camp_bookings').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', new Date(Date.now() - 86_400_000).toISOString())
  if ((count ?? 0) >= MAX_A_DAY) return fail('You made many bookings today. Please message us on WhatsApp.', 429)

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
