'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CalendarDays, Download, Phone, Plus, Trash2 } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { WhatsAppIcon } from '@/components/BrandIcons'
import PhotoField from '@/components/PhotoField'
import { adminFetch, csvCell, downloadCsv, errorText, whatsAppLink } from '@/lib/admin-client'
import type { CampBooking } from '@/lib/camp-bookings'
import { addDays, campDates, MAX_CAMP_DAYS } from '@/lib/camp-dates'
import { BOOKING_STATUSES, canBook, statusLabel, type Camp } from '@/lib/camps'

type Staff = { phone: string; name: string }
type Booking = CampBooking & { when: string }
// The button that moves a booking one step forward, the same as for orders.
const NEXT: Record<string, { status: string; label: string }> = { new: { status: 'confirmed', label: 'Accept booking' }, confirmed: { status: 'attended', label: 'Mark as came' } }
const BADGE: Record<string, string> = { new: 'bg-amber-100 text-amber-900', confirmed: 'bg-secondary text-secondary-foreground', cancelled: 'bg-red-50 text-red-800' }

const NEW_CAMP = { title: '', text: '', date: '', end: '', time: '', place: '', picture: '', open: true, popup: true }

/** One form for a new camp and for changing a camp. */
function CampForm({ camp, onSaved, onCancel, onDelete }: { camp: Camp | null; onSaved: (message: string) => void; onCancel: () => void; onDelete?: () => void }) {
  const [draft, setDraft] = useState(() => (camp ? { title: camp.title, text: camp.text, date: camp.date || '', end: camp.end || '', time: camp.time, place: camp.place, picture: camp.picture, open: camp.open, popup: camp.popup } : NEW_CAMP))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key: 'title' | 'text' | 'time' | 'place') => ({ value: draft[key], onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value }) })
  const save = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      await adminFetch('/api/admin/camps', { method: camp ? 'PATCH' : 'POST', body: camp ? { camp: camp.id, ...draft } : draft })
      onSaved(camp ? `${draft.title} saved. The website shows it now.` : `${draft.title} added. People can see it on the website now.`)
    } catch (problem) { setError(errorText(problem)); setBusy(false) }
  }
  const dates = campDates(draft.date, draft.end)
  return (
    <form className="panel space-y-4" onSubmit={save}>
      <h2 className="text-lg font-semibold">{camp ? `Change ${camp.title}` : 'Add a camp'}</h2>
      <label className="label">Name of the camp<input required minLength={3} maxLength={80} placeholder="Free Eye Camp" className="field" {...set('title')} /></label>
      <label className="label">What happens at the camp (optional)<textarea rows={2} maxLength={400} className="field" {...set('text')} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">Day, or first day<input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value, end: draft.end > event.target.value && event.target.value ? draft.end : '' })} className="field" /></label>
        <label className="label">Last day (only if it is longer than one day)<input type="date" disabled={!draft.date} min={draft.date || undefined} max={draft.date ? addDays(draft.date, MAX_CAMP_DAYS - 1) : undefined} value={draft.end} onChange={(event) => setDraft({ ...draft, end: event.target.value })} className="field" /></label>
      </div>
      <p className="flex gap-2.5 rounded-xl bg-muted p-3.5 text-sm" aria-live="polite"><CalendarDays className="size-5 shrink-0 text-primary" aria-hidden="true" />{dates ? `Customers see: ${dates}` : 'No date yet. Customers see “Date coming soon”, and can already book.'}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="label">Time<input maxLength={80} placeholder="10 am to 2 pm" className="field" {...set('time')} /></label>
        <label className="label">Place (empty means our shop)<input maxLength={200} className="field" {...set('place')} /></label>
      </div>
      <PhotoField label="Picture for the pop-up (optional)" value={draft.picture} onChange={(picture) => setDraft((value) => ({ ...value, picture }))} onError={setError} />
      <label className="flex items-center gap-2.5 text-sm font-medium"><input type="checkbox" checked={draft.open} onChange={(event) => setDraft({ ...draft, open: event.target.checked })} className="size-4 accent-primary" />People can book</label>
      <label className="flex items-center gap-2.5 text-sm font-medium"><input type="checkbox" checked={draft.popup} onChange={(event) => setDraft({ ...draft, popup: event.target.checked })} className="size-4 accent-primary" />Show in the pop-up and the yellow line until the camp is over</label>
      {draft.popup && !draft.date && <p className="text-sm text-muted-foreground">The pop-up starts when you choose a date.</p>}
      {error && <p role="alert" className="note-error">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="btn btn-primary">{camp ? 'Save camp' : 'Add camp'}</button>
        <button type="button" onClick={onCancel} className="btn btn-outline">Cancel</button>
        {onDelete && <button type="button" disabled={busy} onClick={onDelete} className="btn btn-danger ml-auto"><Trash2 className="size-4" aria-hidden="true" />Delete camp</button>}
      </div>
    </form>
  )
}
export default function AdminCamps() {
  const [camps, setCamps] = useState<Camp[]>([])
  const [bookings, setBookings] = useState<Booking[] | null>(null)
  const [form, setForm] = useState<{ camp: Camp | null } | null>(null)
  const [staff, setStaff] = useState<Staff[]>([])
  const [busyId, setBusyId] = useState('')
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const load = useCallback(() => adminFetch<{ camps: Camp[]; bookings: Booking[]; staff: Staff[] }>('/api/admin/camps').then((data) => { setCamps(data.camps); setBookings(data.bookings); setStaff(data.staff || []); setError('') }).catch((problem) => { setError(errorText(problem)); setBookings((value) => value || []) }), [])
  useEffect(() => {
    load()
    const timer = window.setInterval(load, 30_000)
    return () => window.clearInterval(timer)
  }, [load])

  const act = async (id: string, body: Record<string, string>) => {
    setBusyId(id)
    let problem = ''
    try { await adminFetch('/api/admin/camps', { method: 'PATCH', body: { id, ...body } }) } catch (failure) { problem = errorText(failure) }
    await load()
    if (problem) setError(problem)
    setBusyId('')
  }
  const remove = async (item: CampBooking) => {
    if (!window.confirm(`Delete the booking of ${item.full_name}? This cannot be undone.`)) return
    try { await adminFetch('/api/admin/camps', { method: 'DELETE', body: { id: item.id } }); await load() } catch (problem) { setError(errorText(problem)) }
  }

  const removeCamp = async (camp: Camp) => {
    if (!window.confirm(`Delete ${camp.title}? This cannot be undone.`)) return
    setDone('')
    try { await adminFetch('/api/admin/camps', { method: 'DELETE', body: { camp: camp.id } }); setForm(null); await load(); setDone(`${camp.title} deleted.`) } catch (problem) { setError(errorText(problem)) }
  }
  const openForm = (camp: Camp | null) => { setDone(''); setError(''); setForm({ camp }); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  const all = bookings || []
  const term = search.trim().toLowerCase()
  const shown = all.filter((item) => (!filter || item.camp_id === filter) && `${item.full_name} ${item.phone} ${item.email} ${item.address} ${item.booking_number}`.toLowerCase().includes(term))
  const coming = (camp: Camp) => all.filter((item) => item.camp_id === camp.id && (item.camp_date || null) === camp.date && ['new', 'confirmed'].includes(item.status)).length
  const exportCsv = () => downloadCsv(`medglow-camp-bookings-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Booking', 'Camp', 'Camp date', 'Name', 'Age', 'Phone', 'Email', 'Address', 'Time', 'Note', 'Status', 'Accepted by', 'Booked on'].map(csvCell).join(','),
    ...shown.map((item) => [item.booking_number, item.camp_title, item.when, item.full_name, item.age, item.phone, item.email, item.address, item.preferred_time, item.note, statusLabel(item.status), item.handled_by_name, new Date(item.created_at).toLocaleString('en-GB')].map(csvCell).join(',')),
  ])

  return (
    <>
      <AdminHeading title="Camps" text="Add camps, set the dates and follow up every booking. The list updates by itself every 30 seconds."><button data-edit type="button" onClick={() => openForm(null)} className="btn btn-primary"><Plus className="size-4" aria-hidden="true" />Add camp</button><button data-edit type="button" onClick={exportCsv} disabled={!shown.length} className="btn btn-outline"><Download className="size-4" aria-hidden="true" />Download list</button></AdminHeading>
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {done && <p role="status" className="note-ok mb-4">{done}</p>}
      {form ? <CampForm key={form.camp?.id || 'new'} camp={form.camp} onCancel={() => setForm(null)} onDelete={form.camp ? () => removeCamp(form.camp!) : undefined} onSaved={(message) => { setForm(null); setDone(message); load() }} /> : (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{camps.map((camp) => (
          <li key={camp.id} className="panel flex flex-col gap-3">
            <div className="flex-1"><h2 className="font-semibold">{camp.title}</h2><p className="mt-1 text-sm">{camp.date ? camp.when : 'No date yet'}</p><p className="mt-1 text-sm text-muted-foreground">{camp.place}</p></div>
            <p className="text-sm text-muted-foreground">{coming(camp)} booked · {camp.past ? 'Over, hidden on the website' : canBook(camp) ? 'Open for booking' : 'Booking closed'} · {camp.popup && camp.date && canBook(camp) ? 'In the pop-up' : 'Not in the pop-up'}</p>
            <button data-edit type="button" onClick={() => openForm(camp)} className="btn btn-outline btn-small self-start">{camp.past ? 'Set a new date' : 'Change'}</button>
          </li>
        ))}</ul>
      )}
      <div className="mb-5 mt-9 space-y-3">
        <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={!filter} onClick={() => setFilter('')} className="chip">All {all.length}</button>{camps.map((camp) => <button key={camp.id} type="button" aria-pressed={filter === camp.id} onClick={() => setFilter(camp.id)} className="chip">{camp.title} {all.filter((item) => item.camp_id === camp.id).length}</button>)}</div>
        <input type="search" aria-label="Search bookings" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, phone or booking number" className="field mt-0 max-w-md" />
      </div>
      {!bookings ? <p className="text-muted-foreground">Loading…</p> : !shown.length ? <AdminEmpty>{all.length ? 'No bookings match.' : 'No bookings yet.'}</AdminEmpty> : (
        <ul className="space-y-3">
          {shown.map((item) => {
            const next = NEXT[item.status]
            const busy = busyId === item.id
            return (
              <li key={item.id} className={`panel ${item.status === 'new' ? '!border-accent' : ''}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div><h2 className="text-lg font-semibold">{item.full_name}, age {item.age}</h2><p className="text-sm text-muted-foreground">{item.booking_number} · {new Date(item.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>
                  <span className={`rounded-full px-3 py-1 text-sm font-medium ${BADGE[item.status] || 'bg-muted text-foreground'}`}>{statusLabel(item.status)}</span>
                </div>
                <div className="mt-4 grid gap-x-5 gap-y-1.5 text-sm sm:grid-cols-2">
                  <div className="space-y-1.5"><p className="text-base font-medium">{item.camp_title || 'Health camp'}</p><p className="text-muted-foreground">{item.when}</p><p className="text-muted-foreground">Time: {item.preferred_time || 'Any time'}</p></div>
                  <div className="min-w-0 space-y-1.5"><p className="break-words font-medium">{item.address}</p><p className="text-muted-foreground">+{item.phone}</p><p className="break-all text-muted-foreground">{item.email}</p>{item.handled_by_name && <p className="text-muted-foreground">Accepted by {item.handled_by_name}</p>}</div>
                </div>
                {item.note && <p className="mt-3 break-words rounded-lg bg-muted p-2.5 text-sm">{item.note}</p>}
                {item.alert_status === 'failed' && item.status === 'new' && <p className="note-error mt-3">The WhatsApp alert to the team failed. Please call this person.</p>}
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  {next && <button data-edit type="button" disabled={busy} onClick={() => act(item.id, { action: 'status', status: next.status })} className="btn btn-primary btn-small">{next.label}</button>}
                  <a href={whatsAppLink(item.phone)} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small"><WhatsAppIcon className="size-4" />Chat</a>
                  <a href={`tel:+${item.phone}`} className="btn btn-outline btn-small"><Phone className="size-4" aria-hidden="true" />Call</a>
                </div>
                <details data-edit className="mt-4 border-t border-border pt-3 text-sm">
                  <summary className="text-muted-foreground">More options</summary>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select aria-label={`Status of ${item.booking_number}`} disabled={busy} value={item.status} onChange={(event) => act(item.id, { action: 'status', status: event.target.value })} className="field mt-0 w-auto py-1.5">{BOOKING_STATUSES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                    {staff.length > 0 && <select aria-label="Give this booking to" disabled={busy} value="" onChange={(event) => { if (event.target.value) act(item.id, { action: 'assign', phone: event.target.value }) }} className="field mt-0 w-auto py-1.5"><option value="">Give to…</option>{staff.map((person) => <option key={person.phone} value={person.phone}>{person.name}</option>)}</select>}
                    {item.handled_by_name ? <button type="button" disabled={busy} onClick={() => act(item.id, { action: 'release' })} className="btn btn-outline btn-small">Let someone else take it</button> : item.status === 'new' && <button type="button" disabled={busy} onClick={() => act(item.id, { action: 'resend' })} className="btn btn-outline btn-small">Send staff alert again</button>}
                    <button type="button" onClick={() => remove(item)} className="btn btn-danger btn-small"><Trash2 className="size-4" aria-hidden="true" />Delete</button>
                  </div>
                </details>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
