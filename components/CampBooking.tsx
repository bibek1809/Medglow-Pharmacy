'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, MapPin } from 'lucide-react'
import { GoogleButton, isInsideSocialApp } from '@/components/AccountMenu'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { useCart } from '@/components/CartProvider'
import { campSlots, campWhen, canBook, statusLabel, type Camp } from '@/lib/camps'
import { siteConfig } from '@/lib/site-config'

type MyBooking = { id: string; booking_number: string; camp_title: string; when: string; full_name: string; status: string }
const EMPTY = { name: '', phone: '', age: '', address: '', day: '', time: '', note: '', agree: false }

export default function CampBooking({ camps }: { camps: Camp[] }) {
  const { loginOn, user } = useCart()
  const [campId, setCampId] = useState((camps.find(canBook) || camps[0]).id)
  const [form, setForm] = useState(EMPTY)
  const [bookings, setBookings] = useState<MyBooking[]>([])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState<{ bookingNumber: string | null; whatsappLink: string } | null>(null)
  const [insideApp, setInsideApp] = useState(false)
  const camp = camps.find((item) => item.id === campId) || camps[0]

  useEffect(() => {
    setInsideApp(isInsideSocialApp())
    const wanted = camps.find((item) => item.id === new URLSearchParams(window.location.search).get('camp'))
    if (wanted) setCampId(wanted.id)
  }, [camps])
  const choose = (id: string) => {
    // The address keeps the choice, so it is still there after signing in with Google.
    window.history.replaceState(window.history.state, '', `/camps?camp=${id}`)
    setCampId(id); setForm((value) => ({ ...value, day: '', time: '' })); setDone(null); setError('')
  }

  const load = useCallback(() => fetch('/api/camps', { cache: 'no-store' }).then((response) => response.json()).then((data) => setBookings(data.bookings || [])).catch(() => { /* the form still works */ }), [])
  useEffect(() => {
    if (!user) return
    setForm((value) => (value.name ? value : { ...value, name: user.name }))
    load()
  }, [user, load])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setSending(true); setError('')
    try {
      const response = await fetch('/api/camps', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, camp: camp.id }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save your booking. Please book on WhatsApp.')
      setDone(data); setForm({ ...EMPTY, phone: form.phone, address: form.address })
      load()
      // Now the team gets it on WhatsApp, the same way as an order.
      window.setTimeout(() => { window.location.href = data.whatsappLink }, 1500)
    } catch (problem) {
      setError(problem instanceof TypeError ? 'No internet connection. Check your internet and try again.' : problem instanceof Error ? problem.message : 'Could not save your booking. Please book on WhatsApp.')
    } finally { setSending(false) }
  }
  async function cancel(booking: MyBooking) {
    if (!window.confirm(`Cancel the booking for ${booking.full_name}?`)) return
    const response = await fetch('/api/camps', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: booking.id }) }).catch(() => null)
    if (!response?.ok) window.alert('This booking could not be cancelled. Please message us.')
    load()
  }

  const chat = `${siteConfig.whatsapp}?text=${encodeURIComponent(`Namaste MedGlow, I want to book the ${camp.title}.`)}`
  const field = (key: 'name' | 'phone' | 'age' | 'address' | 'day' | 'time' | 'note') => ({ value: form[key], onChange: (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value }) })
  return (
    <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1fr_26rem] lg:gap-14">
      <div>
        <fieldset>
          <legend className="text-lg font-semibold">Choose a camp</legend>
          <div className="mt-4 space-y-3">
            {camps.map((item) => (
              <label key={item.id} className={`block cursor-pointer rounded-2xl border p-5 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring sm:p-6 ${item.id === camp.id ? 'border-primary bg-secondary' : 'border-border bg-card hover:border-primary'}`}>
                <span className="flex items-start justify-between gap-4"><span className="font-display text-xl font-semibold tracking-[-0.01em]">{item.title}</span><input type="radio" name="camp" value={item.id} checked={item.id === camp.id} onChange={() => choose(item.id)} className="mt-1.5 size-5 shrink-0 accent-primary" /></span>
                {item.text && <span className="mt-1 block leading-relaxed text-muted-foreground">{item.text}</span>}
                <span className="mt-3 flex gap-2.5 font-medium"><CalendarDays className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />{campWhen(item)}</span>
                <span className="mt-1.5 flex gap-2.5 text-muted-foreground"><MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />{item.place}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {bookings.length > 0 && (
          <section className="mt-10" aria-labelledby="my-bookings">
            <h2 id="my-bookings" className="text-lg font-semibold">Your bookings</h2>
            <ul className="mt-3 border-t border-border">
              {bookings.map((booking) => (
                <li key={booking.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
                  <div><p className="font-medium">{booking.full_name}, {booking.camp_title}</p><p className="text-sm text-muted-foreground">{booking.booking_number} · {booking.when} · {statusLabel(booking.status)}</p></div>
                  {['new', 'confirmed'].includes(booking.status) && <button type="button" onClick={() => cancel(booking)} className="btn btn-outline btn-small">Cancel</button>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="panel lg:sticky lg:top-24">
        <h2 className="text-xl font-semibold">{camp.title}</h2>
        {done ? (
          <div role="status" className="mt-4 space-y-4">
            <p className="note-ok">{done.bookingNumber ? <><strong>Your booking is saved.</strong> Your number is {done.bookingNumber}. WhatsApp opens now. Press Send so our team can confirm.</> : <><strong>One more step.</strong> WhatsApp opens now with your booking. Press Send, or our team will not receive it.</>}</p>
            <a href={done.whatsappLink} target="_blank" rel="noopener noreferrer" className="btn btn-primary w-full"><WhatsAppIcon className="size-4" />Send on WhatsApp</a>
            <button type="button" onClick={() => setDone(null)} className="btn btn-outline w-full">Book for another person</button>
          </div>
        ) : !canBook(camp) ? (
          <p className="note-ok mt-4">Booking for this camp is closed. Choose another camp, or ask us about the next one.</p>
        ) : !loginOn ? (
          <div className="mt-2 space-y-4"><p className="leading-relaxed text-muted-foreground">Online booking starts soon. You can already book with our team on WhatsApp.</p><a href={chat} target="_blank" rel="noopener noreferrer" className="btn btn-primary w-full"><WhatsAppIcon className="size-4" />Book on WhatsApp</a></div>
        ) : !user ? (
          <div className="mt-2 space-y-4">
            <p className="leading-relaxed text-muted-foreground">Sign in first, so you can see or cancel your booking later.</p>
            {insideApp ? <p className="note-ok">Google sign-in does not work inside this app. Open medglowpharmacy.com.np/camps in Chrome or Safari, or book on WhatsApp.</p> : <GoogleButton key={camp.id} className="w-full" />}
            <a href={chat} target="_blank" rel="noopener noreferrer" className="btn btn-outline w-full"><WhatsAppIcon className="size-4" />Book on WhatsApp</a>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-3 space-y-4">
            <p className="text-sm text-muted-foreground">Signed in as <span className="break-all font-medium text-foreground">{user.email}</span></p>
            <label className="label">Full name of the person coming<input required minLength={2} maxLength={80} autoComplete="name" className="field" {...field('name')} /></label>
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <label className="label">Mobile number<input required type="tel" inputMode="tel" maxLength={25} autoComplete="tel" placeholder="98XXXXXXXX" className="field" {...field('phone')} /></label>
              <label className="label">Age<input required type="number" inputMode="numeric" min={0} max={120} className="field" {...field('age')} /></label>
            </div>
            <label className="label">Address<input required minLength={2} maxLength={200} placeholder="Dadhikot, Bhaktapur" className="field" {...field('address')} /></label>
            {camp.days.length > 0 && <label className="label">Which day will you come?<select required className="field" {...field('day')}><option value="">Choose a day</option>{camp.days.map((day) => <option key={day.date} value={day.date}>{day.label}</option>)}</select></label>}
            <label className="label">What time will you come?<select required className="field" {...field('time')}><option value="">Choose a time</option>{campSlots(camp).map((slot) => <option key={slot} value={slot}>{slot}</option>)}</select></label>
            <label className="label">Anything we should know? (optional)<textarea rows={2} maxLength={500} className="field" {...field('note')} /></label>
            <label className="flex gap-3 text-sm leading-relaxed"><input type="checkbox" required checked={form.agree} onChange={(event) => setForm({ ...form, agree: event.target.checked })} className="mt-1 size-4 shrink-0 accent-primary" /><span>MedGlow may keep these details to organise the camp and contact me. If the person is under 18, I am their parent or guardian.</span></label>
            {error && <p role="alert" className="note-error">{error}</p>}
            <button type="submit" disabled={sending} className="btn btn-primary w-full">{sending ? 'Booking…' : 'Book my place'}</button>
          </form>
        )}
      </div>
    </div>
  )
}
