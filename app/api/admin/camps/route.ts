import { after } from 'next/server'
import { getAdminUser, getViewer } from '@/lib/admin-auth'
import { dispatchBookingAlerts, getCamps, type CampBooking } from '@/lib/camp-bookings'
import { addDays, campDates, MAX_CAMP_DAYS, nepalToday, type CampRow } from '@/lib/camp-dates'
import { BOOKING_STATUSES } from '@/lib/camps'
import { isPictureUrl, text } from '@/lib/form-input'
import { refreshWebsite } from '@/lib/refresh-website'
import { createAdminClient } from '@/lib/supabase/server'
import { readTeam } from '@/lib/team-alerts'
import { pushTaken } from '@/lib/team-alerts'

export const dynamic = 'force-dynamic'
const bad = (error: string, status = 400) => Response.json({ error }, { status })
const denied = () => bad('Admin access required', 403)
const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value)
function down(error: { code?: string; message: string }) {
  console.error('Admin camps request failed', error.code, error.message)
  return bad(['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error.code || '') ? 'Run the file 20261221000000_camp_dates_and_repeats.sql in Supabase first.' : 'The database did not answer. Please try again.', 500)
}

export async function GET() {
  if (!(await getViewer())) return denied()
  const admin = await getAdminUser()
  const { data, error } = await createAdminClient().from('camp_bookings').select('*').order('created_at', { ascending: false }).limit(1000)
  if (error) return down(error)
  const bookings = (data as CampBooking[]).map((item) => ({ ...item, when: campDates(item.camp_date, item.camp_end) || 'No date yet' }))
  return Response.json({ camps: await getCamps(), bookings, staff: admin ? (await readTeam().catch(() => [])).filter((one) => one.phone).map((one) => ({ phone: one.phone, name: one.full_name })) : [] })
}

const isDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))

/** Checks the camp form. Returns the row to save, or the problem in words. */
function readCampForm(body: Record<string, unknown>, before: CampRow | null): string | Omit<CampRow, 'id'> {
  const title = text(body.title, 80)
  if (title.length < 3) return 'Please write the name of the camp.'
  const date = body.date || null
  const end = (date && body.end) || null
  if (date !== null && !isDate(date)) return 'Please choose a valid date.'
  if (date && date !== before?.camp_date && date < nepalToday()) return 'This date is over. Please choose today or a later date.'
  if (end !== null && (!isDate(end) || end < date!)) return 'The last day must be after the first day.'
  if (end && end >= addDays(date!, MAX_CAMP_DAYS)) return `A camp can be up to ${MAX_CAMP_DAYS} days long.`
  if (body.picture && !isPictureUrl(body.picture)) return 'This picture cannot be used. Please choose it again.'
  return {
    title, about: text(body.text, 400), camp_date: date, camp_end: end === date ? null : end, camp_time: text(body.time, 80), place: text(body.place, 200),
    picture: body.picture ? String(body.picture) : '', is_open: body.open === true, show_popup: body.popup === true,
  }
}

/** Adds a new camp. */
export async function POST(request: Request) {
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return bad('Invalid camp.')
  const values = readCampForm(body, null)
  if (typeof values === 'string') return bad(values)
  const name = values.title!.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'camp'
  const id = `${name}-${crypto.randomUUID().slice(0, 4)}`
  const { error } = await createAdminClient().from('camps').insert({ id, ...values })
  if (error) return down(error)
  refreshWebsite()
  return Response.json({ success: true, id }, { status: 201 })
}

/** Changes a camp ({ camp, title, date, end and the rest of the form }) or handles a booking ({ id, action }), the same way as orders. */
export async function PATCH(request: Request) {
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null)
  const db = createAdminClient()
  const updated_at = new Date().toISOString()

  if (typeof body?.camp === 'string') {
    const { data: before, error: campError } = await db.from('camps').select('*').eq('id', body.camp).maybeSingle()
    if (campError) return down(campError)
    if (!before) return bad('Camp not found.', 404)
    const values = readCampForm(body, before as CampRow)
    if (typeof values === 'string') return bad(values)
    const { error } = await db.from('camps').update({ ...values, updated_at }).eq('id', body.camp)
    if (error) return down(error)
    // People who are waiting see the new date on their booking too. When the last camp is over, its bookings keep their old date.
    const lastDay = before.camp_end || before.camp_date
    if (!lastDay || lastDay >= nepalToday()) {
      const waiting = db.from('camp_bookings').update({ camp_title: values.title, camp_date: values.camp_date, camp_end: values.camp_end, updated_at }).eq('camp_id', body.camp).in('status', ['new', 'confirmed'])
      const { error: bookingError } = await (before.camp_date ? waiting.eq('camp_date', before.camp_date) : waiting.is('camp_date', null))
      if (bookingError) return down(bookingError)
    }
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
    const person = (await readTeam().catch(() => [])).find((one) => one.phone && one.phone === String(body.phone || '').replace(/\D/g, ''))
    if (!person) return bad('Unknown staff number.')
    change = { handled_by_phone: person.phone, handled_by_name: person.full_name, status: booking.status === 'new' ? 'confirmed' : booking.status }
    after(() => pushTaken('Booking', booking.booking_number, person.full_name, '/admin/camps').catch(() => undefined))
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
  if (typeof body?.camp === 'string') {
    const { error } = await createAdminClient().from('camps').delete().eq('id', body.camp)
    if (error?.code === '23503') return bad('People have booked this camp, so it cannot be deleted. Switch off "People can book" instead.', 409)
    if (error) return down(error)
    refreshWebsite()
    return Response.json({ success: true })
  }
  if (!isId(body?.id)) return bad('Missing booking.')
  const { error } = await createAdminClient().from('camp_bookings').delete().eq('id', body.id)
  return error ? down(error) : Response.json({ success: true })
}
