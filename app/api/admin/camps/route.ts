import { after } from 'next/server'
import { getAdminUser } from '@/lib/admin-auth'
import { dispatchBookingAlerts, getCamps, type CampBooking } from '@/lib/camp-bookings'
import { BOOKING_STATUSES, isCampId } from '@/lib/camps'
import { text } from '@/lib/form-input'
import { refreshWebsite } from '@/lib/refresh-website'
import { createAdminClient } from '@/lib/supabase/server'
import { getStaff, sendTakenNotice } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'
const bad = (error: string, status = 400) => Response.json({ error }, { status })
const denied = () => bad('Admin access required', 403)
const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value)
function down(error: { code?: string; message: string }) {
  console.error('Admin camps request failed', error.code, error.message)
  return bad(error.code === '42P01' || error.code === 'PGRST205' ? 'Run the file 20261218000000_camps.sql in Supabase first.' : 'The database did not answer. Please try again.', 500)
}

export async function GET() {
  if (!(await getAdminUser())) return denied()
  const { data, error } = await createAdminClient().from('camp_bookings').select('*').order('created_at', { ascending: false }).limit(1000)
  if (error) return down(error)
  return Response.json({ camps: await getCamps(), bookings: data, staff: getStaff() })
}

/** Changes a camp ({ camp, date, time, place, open }) or handles a booking ({ id, action }), the same way as orders. */
export async function PATCH(request: Request) {
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null)
  const db = createAdminClient()
  const updated_at = new Date().toISOString()

  if (isCampId(body?.camp)) {
    const date = body.date || null
    if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))) return bad('Please choose a valid date.')
    const { error } = await db.from('camps').upsert({ id: body.camp, camp_date: date, camp_time: text(body.time, 80), place: text(body.place, 200), is_open: body.open === true, updated_at })
    if (error) return down(error)
    // People who are waiting see the new date on their booking too.
    const { error: bookingError } = await db.from('camp_bookings').update({ camp_date: date, updated_at }).eq('camp_id', body.camp).in('status', ['new', 'confirmed'])
    if (bookingError) return down(bookingError)
    refreshWebsite()
    return Response.json({ success: true })
  }

  if (!isId(body?.id)) return bad('Missing booking.')
  const { data, error: readError } = await db.from('camp_bookings').select('*').eq('id', body.id).maybeSingle()
  if (readError) return down(readError)
  const booking = data as CampBooking | null
  if (!booking) return bad('Booking not found.', 404)

  let change: Partial<CampBooking>
  if (body.action === 'status') {
    if (!BOOKING_STATUSES.some(([status]) => status === body.status)) return bad('Invalid status.')
    change = { status: body.status }
  } else if (body.action === 'assign') {
    const person = getStaff().find((staff) => staff.phone === String(body.phone || '').replace(/\D/g, ''))
    if (!person) return bad('Unknown staff number.')
    change = { handled_by_phone: person.phone, handled_by_name: person.name, status: booking.status === 'new' ? 'confirmed' : booking.status }
    after(() => Promise.all(getStaff().filter((staff) => staff.phone !== person.phone).map((staff) => sendTakenNotice(staff.phone, booking.booking_number, person.name))).catch(() => undefined))
  } else if (body.action === 'release') {
    change = { handled_by_phone: null, handled_by_name: null, status: 'new' }
  } else if (body.action === 'resend') {
    if (booking.handled_by_phone || booking.status !== 'new') return bad('This booking is already accepted.', 409)
    after(() => dispatchBookingAlerts(booking).catch((error) => console.error('Camp alert failed', error)))
    return Response.json({ success: true })
  } else return bad('Unknown action.')

  const { error } = await db.from('camp_bookings').update({ ...change, updated_at }).eq('id', booking.id)
  if (error?.code === '23505') return bad('This person has another booking for the same camp.', 409)
  return error ? down(error) : Response.json({ success: true })
}

export async function DELETE(request: Request) {
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null)
  if (!isId(body?.id)) return bad('Missing booking.')
  const { error } = await createAdminClient().from('camp_bookings').delete().eq('id', body.id)
  return error ? down(error) : Response.json({ success: true })
}
