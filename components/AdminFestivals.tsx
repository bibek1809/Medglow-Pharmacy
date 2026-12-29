'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { AdminHeading, useCanEdit } from '@/components/AdminShell'
import FestivalForm from '@/components/AdminFestivalForm'
import { FestivalBar, FestivalGarland } from '@/components/FestivalDecor'
import { adminFetch, errorText } from '@/lib/admin-client'
import { festivalDay, nepalDay, PERCENTS, type Festival, type FestivalMode } from '@/lib/festivals'

const MODES: [FestivalMode, string][] = [['on', 'Festival look and offer'], ['look', 'Festival look only'], ['off', 'Nothing']]

type List = { festivals: Festival[]; now: string | null }
const finished = (festival: Festival) => festival.end < nepalDay(Date.now())

export default function AdminFestivals() {
  const [festivals, setFestivals] = useState<Festival[] | null>(null)
  const [now, setNow] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState('') // the festival whose look or dates are shown
  const [dates, setDates] = useState(['', ''])
  const [form, setForm] = useState('') // 'new', or the id of the festival being changed

  const show = useCallback((data: List) => { setFestivals(data.festivals || []); setNow(data.now) }, [])
  const load = useCallback(() => adminFetch<List>('/api/admin/festivals').then(show), [show])
  useEffect(() => { load().catch((problem) => { setError(errorText(problem)); setFestivals([]) }) }, [load])

  const canEdit = useCanEdit()
  async function change(body: object, done: string, method: 'PATCH' | 'POST' | 'DELETE' = 'PATCH') {
    setBusy(true); setError(''); setMessage('')
    try { show(await adminFetch<List>('/api/admin/festivals', { method, body })); setMessage(done); return true } catch (problem) { setError(errorText(problem)); return false } finally { setBusy(false) }
  }

  return (
    <>
      <AdminHeading title="Festivals" text="The website puts on the festival look and the offer by itself, and takes them off again. The offer is 2% until you choose another percentage." />
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      <div className="mb-5">{form === 'new'
        ? <div className="overflow-hidden rounded-2xl border border-border bg-card"><FestivalForm busy={busy} onClose={() => setForm('')} onSave={async (own) => { if (await change(own, `${own.name} is added. It starts by itself.`, 'POST')) setForm('') }} /></div>
        : <button data-edit type="button" disabled={!festivals} onClick={() => setForm('new')} className="btn btn-primary"><Plus className="size-4" aria-hidden="true" />Add your own festival</button>}</div>
      {!festivals && <p className="text-muted-foreground">Loading…</p>}
      <ul className="space-y-3">
        {(festivals || []).map((festival) => (
          <li key={festival.key} className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-semibold">{festival.name}{now === festival.key && <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-900">On the website now</span>}</p>
                <p className="text-sm text-muted-foreground">{festivalDay(festival.start)} to {festivalDay(festival.end, true)}{festival.changed ? ' (your dates)' : ''}{festival.own ? (festival.own.yearly ? ' · yours, every year' : finished(festival) ? ' · yours, finished' : ' · yours, one time') : ''}</p>
              </div>
              <label className="text-sm"><span className="sr-only">What the website shows at {festival.name}</span><select value={festival.mode} disabled={busy || !canEdit} onChange={(event) => { const mode = event.target.value as FestivalMode; change({ key: festival.key, mode }, `${festival.name}: ${MODES.find(([value]) => value === mode)?.[1]}.`) }} className="field mt-0">{MODES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              {festival.mode === 'on' && <label className="text-sm"><span className="sr-only">Offer at {festival.name}</span><select value={festival.percent} disabled={busy || !canEdit} onChange={(event) => { const percent = Number(event.target.value); change({ key: festival.key, percent }, `${festival.name}: ${percent}% off.${now === festival.key ? ' The website shows the new prices in a moment.' : ''}`) }} className="field mt-0">{PERCENTS.map((value) => <option key={value} value={value}>{value}% off</option>)}</select></label>}
              {festival.own ? <>
                <button data-edit type="button" aria-expanded={form === festival.id} onClick={() => setForm(form === festival.id ? '' : festival.id)} className="btn btn-outline btn-small">{form === festival.id ? 'Close' : 'Edit'}</button>
                <button data-edit type="button" disabled={busy} onClick={() => { if (window.confirm(`Delete ${festival.name}? This cannot be undone.`)) change({ id: festival.id }, `${festival.name} is deleted.`, 'DELETE') }} className="btn btn-outline btn-small">Delete</button>
              </> : <button data-edit type="button" aria-expanded={open === festival.key} onClick={() => { setOpen(open === festival.key ? '' : festival.key); setDates([festival.start, festival.end]) }} className="btn btn-outline btn-small">{open === festival.key ? 'Close' : 'Look and dates'}</button>}
            </div>
            {festival.own && form === festival.id && <div className="border-t border-border"><FestivalForm old={festival.own} oldPercent={festival.percent} busy={busy} onClose={() => setForm('')} onSave={async (own) => { if (await change({ ...own, id: festival.id }, `${own.name} is saved.`, 'POST')) setForm('') }} /></div>}
            {open === festival.key && <div className="border-t border-border">
              <div inert><FestivalBar festival={festival} /><FestivalGarland theme={festival.theme} /></div>
              <form onSubmit={(event) => { event.preventDefault(); change({ key: festival.key, dates }, `The dates of ${festival.name} are saved.`) }} className="flex flex-wrap items-end gap-3 p-4">
                <label className="label">First day<input type="date" required value={dates[0]} onChange={(event) => setDates([event.target.value, dates[1]])} className="field" /></label>
                <label className="label">Last day<input type="date" required value={dates[1]} onChange={(event) => setDates([dates[0], event.target.value])} className="field" /></label>
                <button type="submit" disabled={busy} className="btn btn-primary">Save dates</button>
                {festival.changed && <button type="button" disabled={busy} onClick={async () => { if (await change({ key: festival.key, dates: null }, `${festival.name} uses the automatic dates again.`)) setOpen('') }} className="btn btn-outline">Use automatic dates</button>}
              </form>
            </div>}
          </li>
        ))}
      </ul>
      <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">The offer takes your percentage off the normal price, or up to half a percent more (2 to 2.5%), and the normal price is shown crossed out. Products with a very small profit keep their normal price or get only 2%, and so do new products and prices you lowered. 10% is the most, because above it many products would be sold under your cost. Holi, Teej, Dashain and Tihar follow the moon: compare the dates with the Nepali calendar once a year.</p>
    </>
  )
}
