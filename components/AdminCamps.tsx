'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Download, Phone, Trash2 } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { adminFetch, csvCell, downloadCsv, errorText, whatsAppLink } from '@/lib/admin-client'
import type { CampBooking } from '@/lib/camp-bookings'
import { BOOKING_STATUSES, campDate, campTitle, statusLabel, type Camp } from '@/lib/camps'

type Staff = { phone: string; name: string }
// The button that moves a booking one step forward, the same as for orders.
const NEXT: Record<string, { status: string; label: string }> = { new: { status: 'confirmed', label: 'Accept booking' }, confirmed: { status: 'attended', label: 'Mark as came' } }
const BADGE: Record<string, string> = { new: 'bg-amber-100 text-amber-900', confirmed: 'bg-secondary text-secondary-foreground', cancelled: 'bg-red-50 text-red-800' }

function CampSettings({ camp, count, onSaved, onError }: { camp: Camp; count: number; onSaved: (message: string) => void; onError: (message: string) => void }) {
  const [draft, setDraft] = useState({ date: camp.date || '', time: camp.time, place: camp.place, open: camp.open })
  const [busy, setBusy] = useState(false)
  const save = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    try {
      await adminFetch('/api/admin/camps', { method: 'PATCH', body: { camp: camp.id, ...draft } })
      onSaved(`${camp.title} saved. The website shows it now.`)
    } catch (problem) { onError(errorText(problem)) } finally { setBusy(false) }
  }
  return (
    <form className="panel space-y-3" onSubmit={save}>
      <div><h2 className="font-semibold">{camp.title}</h2><p className="text-sm text-muted-foreground">{count} booked</p></div>
      <label className="label">Date<input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} className="field" /></label>
      <label className="label">Time<input maxLength={80} placeholder="10 am to 2 pm" value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} className="field" /></label>
      <label className="label">Place<input maxLength={200} value={draft.place} onChange={(event) => setDraft({ ...draft, place: event.target.value })} className="field" /></label>
      <label className="flex items-center gap-2.5 text-sm font-medium"><input type="checkbox" checked={draft.open} onChange={(event) => setDraft({ ...draft, open: event.target.checked })} className="size-4 accent-primary" />People can book</label>
      <button type="submit" disabled={busy} className="btn btn-primary btn-small">Save</button>
    </form>
  )
}

export default function AdminCamps() {
  const [camps, setCamps] = useState<Camp[]>([])
  const [bookings, setBookings] = useState<CampBooking[] | null>(null)
  const [staff, setStaff] = useState<Staff[]>([])
  const [busyId, setBusyId] = useState('')
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const load = useCallback(() => adminFetch<{ camps: Camp[]; bookings: CampBooking[]; staff: Staff[] }>('/api/admin/camps').then((data) => { setCamps(data.camps); setBookings(data.bookings); setStaff(data.staff || []); setError('') }).catch((problem) => { setError(errorText(problem)); setBookings((value) => value || []) }), [])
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

  const all = bookings || []
  const term = search.trim().toLowerCase()
  const shown = all.filter((item) => (!filter || item.camp_id === filter) && `${item.full_name} ${item.phone} ${item.email} ${item.address} ${item.booking_number}`.toLowerCase().includes(term))
  const coming = (id: string) => all.filter((item) => item.camp_id === id && ['new', 'confirmed'].includes(item.status)).length
  const exportCsv = () => downloadCsv(`medglow-camp-bookings-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Booking', 'Camp', 'Camp date', 'Name', 'Age', 'Phone', 'Email', 'Address', 'Best time', 'Note', 'Status', 'Accepted by', 'Booked on'].map(csvCell).join(','),
    ...shown.map((item) => [item.booking_number, campTitle(item.camp_id), item.camp_date, item.full_name, item.age, item.phone, item.email, item.address, item.preferred_time, item.note, statusLabel(item.status), item.handled_by_name, new Date(item.created_at).toLocaleString('en-GB')].map(csvCell).join(',')),
  ])

  return (
    <>
      <AdminHeading title="Camps" text="Set the dates and follow up every booking. The list updates by itself every 30 seconds."><button type="button" onClick={exportCsv} disabled={!shown.length} className="btn btn-outline"><Download className="size-4" aria-hidden="true" />Download list</button></AdminHeading>
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {done && <p role="status" className="note-ok mb-4">{done}</p>}
      <div className="grid gap-4 md:grid-cols-3">{camps.map((camp) => <CampSettings key={camp.id} camp={camp} count={coming(camp.id)} onSaved={(message) => { setDone(message); load() }} onError={setError} />)}</div>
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
                  <div className="space-y-1.5"><p className="text-base font-medium">{campTitle(item.camp_id)}</p><p className="text-muted-foreground">{campDate(item.camp_date) || 'No date yet'}</p><p className="text-muted-foreground">Best time: {item.preferred_time || 'Any time'}</p></div>
                  <div className="min-w-0 space-y-1.5"><p className="break-words font-medium">{item.address}</p><p className="text-muted-foreground">+{item.phone}</p><p className="break-all text-muted-foreground">{item.email}</p>{item.handled_by_name && <p className="text-muted-foreground">Accepted by {item.handled_by_name}</p>}</div>
                </div>
                {item.note && <p className="mt-3 break-words rounded-lg bg-muted p-2.5 text-sm">{item.note}</p>}
                {item.alert_status === 'failed' && item.status === 'new' && <p className="note-error mt-3">The WhatsApp alert to the team failed. Please call this person.</p>}
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  {next && <button type="button" disabled={busy} onClick={() => act(item.id, { action: 'status', status: next.status })} className="btn btn-primary btn-small">{next.label}</button>}
                  <a href={whatsAppLink(item.phone)} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small"><WhatsAppIcon className="size-4" />Chat</a>
                  <a href={`tel:+${item.phone}`} className="btn btn-outline btn-small"><Phone className="size-4" aria-hidden="true" />Call</a>
                </div>
                <details className="mt-4 border-t border-border pt-3 text-sm">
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
