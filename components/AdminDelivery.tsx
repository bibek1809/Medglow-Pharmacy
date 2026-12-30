'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { findPlaces, FREE_DELIVERY_FROM, placeName, PLACES_URL, type Place } from '@/lib/delivery-places'
import type { Change, DeliverySettings } from '@/lib/delivery-store'
import { formatNPR } from '@/lib/product-types'

const EMPTY = { code: '', name: '', district: '', municipality: '', areas: '', charge: '' }
const FILTERS = { all: 'All', own: 'Added by us', without: 'Without a charge', off: 'Switched off' } as const
const PAGE = 40
const toCharge = (text: string) => (text.trim() ? Number(text) : null)

export default function AdminDelivery() {
  const [courier, setCourier] = useState<Place[] | null>(null)
  const [settings, setSettings] = useState<DeliverySettings | null>(null)
  const [draft, setDraft] = useState<typeof EMPTY | null>(null)
  const [typed, setTyped] = useState('')
  const [filter, setFilter] = useState<keyof typeof FILTERS>('all')
  const [shown, setShown] = useState(PAGE)
  const [district, setDistrictName] = useState('')
  const [manyCharge, setManyCharge] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const top = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const [list, own] = await Promise.all([adminFetch<Place[]>(PLACES_URL), adminFetch<DeliverySettings>('/api/admin/delivery')])
      setCourier(list); setSettings(own); setError('')
    } catch (problem) { setError(errorText(problem)) }
  }, [])
  useEffect(() => { load() }, [load])

  const run = async (method: string, body: unknown, message: string) => {
    setBusy(true); setError(''); setDone('')
    try { setSettings(await adminFetch<DeliverySettings>('/api/admin/delivery', { method, body })); setDone(message); return true } catch (problem) { setError(errorText(problem)); top.current?.scrollIntoView({ block: 'center' }); return false } finally { setBusy(false) }
  }

  const places = useMemo(() => [...(settings?.own || []), ...(courier || [])], [settings, courier])
  const districts = useMemo(() => [...new Set(places.map((place) => place[3]))].sort(), [places])
  const list = useMemo(() => {
    const own = new Set(settings?.own.map(([code]) => code)), changes = settings?.changes || {}
    const fits = ([code, , , placeDistrict]: Place) => (!district || placeDistrict === district) && (filter === 'all' || (filter === 'own' ? own.has(code) : filter === 'off' ? !!changes[code]?.off : changes[code]?.charge === undefined && !changes[code]?.off))
    return (typed.trim().length >= 2 ? findPlaces(places, typed, 1000).map(({ place }) => place) : places).filter(fits)
  }, [places, settings, typed, filter, district])
  const inDistrict = places.filter((place) => place[3] === district)

  async function add(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    const { code, charge, ...rest } = draft
    if (await run('POST', { ...rest, ...(code ? { code } : {}), charge: toCharge(charge) }, code ? 'Place saved.' : `${draft.name} was added. Customers can choose it now.`)) setDraft(null)
  }
  async function chargeDistrict(event: FormEvent) {
    event.preventDefault()
    const charge = toCharge(manyCharge)
    if (!window.confirm(`${charge === null ? 'Take away the charge' : `Set ${formatNPR(charge)}`} for all ${inDistrict.length} places in ${district}? This also changes places that have another charge now.`)) return
    if (await run('PATCH', { codes: inDistrict.map(([code]) => code), charge }, `${inDistrict.length} places in ${district} were changed.`)) setManyCharge('')
  }
  const edit = ([code, name, municipality, district, areas]: Place, change?: Change) => { setDraft({ code, name, district, municipality: municipality === name ? '' : municipality, areas, charge: change?.charge === undefined ? '' : String(change.charge) }); top.current?.scrollIntoView({ block: 'start' }) }
  const search = (text: string) => { setTyped(text); setShown(PAGE) }
  const withCharge = places.filter(([code]) => settings?.changes[code]?.charge !== undefined).length

  return (
    <>
      <div ref={top} className="scroll-mt-6" />
      <AdminHeading title="Delivery places" text={`Where customers can order to, and what the delivery costs. From ${formatNPR(FREE_DELIVERY_FROM)} the delivery is free.`}>
        {!draft && settings && <button type="button" onClick={() => setDraft(EMPTY)} className="btn btn-primary"><Plus className="size-4" aria-hidden="true" />Add a place</button>}
      </AdminHeading>
      {error && <p role="alert" className="note-error mb-4">{error}{!settings && <button type="button" onClick={load} className="btn btn-outline btn-small ml-3">Try again</button>}</p>}
      <p role="status" className={done ? 'note-ok mb-4' : 'sr-only'}>{done}</p>

      {draft && <form onSubmit={add} className="panel mb-6 space-y-4">
        <h2 className="text-lg font-semibold">{draft.code ? 'Change this place' : 'Add a place'}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Name of the place<input required minLength={2} maxLength={60} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Dadhikot" className="field" /></label>
          <label className="label">District<input required minLength={3} maxLength={40} list="districts" value={draft.district} onChange={(event) => setDraft({ ...draft, district: event.target.value })} placeholder="Bhaktapur" className="field" /></label>
          <label className="label">Municipality (optional)<input maxLength={60} value={draft.municipality} onChange={(event) => setDraft({ ...draft, municipality: event.target.value })} className="field" /></label>
          <label className="label">Delivery charge in rupees (optional)<input inputMode="numeric" pattern="[0-9]*" maxLength={4} value={draft.charge} onChange={(event) => setDraft({ ...draft, charge: event.target.value })} className="field" /></label>
        </div>
        <label className="label">Areas it covers, with commas (optional)<input maxLength={300} value={draft.areas} onChange={(event) => setDraft({ ...draft, areas: event.target.value })} placeholder="Harsha Chowk, Sirutar, Gundu" className="field" /></label>
        <datalist id="districts">{districts.map((district) => <option key={district} value={district} />)}</datalist>
        <div className="flex gap-2"><button type="submit" disabled={busy} className="btn btn-primary">{draft.code ? 'Save place' : 'Add place'}</button><button type="button" onClick={() => setDraft(null)} className="btn btn-outline">Cancel</button></div>
      </form>}

      {!settings || !courier ? !error && <p className="text-muted-foreground">Loading…</p> : <>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="label">Search<input type="search" value={typed} onChange={(event) => search(event.target.value)} placeholder="Tole, town or district" className="field" /></label>
          <label className="label">District<select value={district} onChange={(event) => { setDistrictName(event.target.value); setManyCharge(''); setShown(PAGE) }} className="field"><option value="">All districts</option>{districts.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
        </div>
        {district && <form onSubmit={chargeDistrict} className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-4">
          <label className="label">One charge for all of {district}, in rupees<input inputMode="numeric" pattern="[0-9]*" maxLength={4} value={manyCharge} onChange={(event) => setManyCharge(event.target.value)} placeholder="Empty: no charge" className="field" /></label>
          <button type="submit" disabled={busy} className="btn btn-outline">Set for {inDistrict.length} {inDistrict.length === 1 ? 'place' : 'places'}</button>
        </form>}
        <div className="mb-3 mt-4 flex flex-wrap gap-2">{(Object.keys(FILTERS) as (keyof typeof FILTERS)[]).map((key) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => { setFilter(key); setShown(PAGE) }} className="chip">{FILTERS[key]}</button>)}</div>
        <p className="mb-4 text-sm text-muted-foreground">{list.length === places.length ? '' : `${list.length} shown. `}{places.length} places, {withCharge} with a charge. Without a charge, the customer reads that we tell it by phone.</p>
        {!list.length ? <AdminEmpty>{filter === 'own' && !typed ? 'You have not added a place yet.' : 'No place found.'}</AdminEmpty> : <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {list.slice(0, shown).map((place) => <Row key={place[0]} place={place} own={settings.own.includes(place)} change={settings.changes[place[0]]} busy={busy} run={run} edit={edit} />)}
        </ul>}
        {list.length > shown && <button type="button" onClick={() => setShown(shown + PAGE)} className="btn btn-outline mt-4">Show more ({list.length - shown})</button>}
      </>}
    </>
  )
}

function Row({ place, own, change, busy, run, edit }: { place: Place; own: boolean; change?: Change; busy: boolean; run: (method: string, body: unknown, message: string) => Promise<boolean>; edit: (place: Place, change?: Change) => void }) {
  const saved = change?.charge === undefined ? '' : String(change.charge)
  const [charge, setCharge] = useState(saved)
  useEffect(() => { setCharge(saved) }, [saved])
  const [code, , municipality, , areas] = place, name = placeName(place)
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4">
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-semibold">{name}{own && <span className="ml-2 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">Added by us</span>}{change?.off && <span className="ml-2 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-800">Switched off</span>}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">{areas ? `Covers ${areas}` : municipality}</p>
        {change && <p className="text-xs text-muted-foreground">Changed by {change.by}, {new Date(change.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <form onSubmit={(event) => { event.preventDefault(); run('PATCH', { codes: [code], charge: toCharge(charge) }, charge.trim() ? `${name}: ${formatNPR(Number(charge))}` : `${name} has no charge now.`) }} className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground" aria-hidden="true">Rs.</span>
          <input aria-label={`Delivery charge to ${name} in rupees`} inputMode="numeric" pattern="[0-9]*" maxLength={4} value={charge} onChange={(event) => setCharge(event.target.value)} placeholder="–" className="field mt-0 w-20" />
          {charge.trim() !== saved && <button type="submit" disabled={busy} className="btn btn-primary btn-small">Save</button>}
        </form>
        <button type="button" disabled={busy} onClick={() => run('PATCH', { codes: [code], off: !change?.off }, change?.off ? `Customers can choose ${name} again.` : `Customers cannot choose ${name} now.`)} className="btn btn-outline btn-small">{change?.off ? 'Switch on' : 'Switch off'}</button>
        {own && <><button type="button" aria-label={`Change ${name}`} onClick={() => edit(place, change)} className="btn btn-outline btn-small"><Pencil className="size-4" aria-hidden="true" /></button><button type="button" aria-label={`Delete ${name}`} disabled={busy} onClick={() => { if (window.confirm(`Delete ${name} from the list?`)) run('DELETE', { code }, `${name} was deleted.`) }} className="btn btn-outline btn-small text-red-800"><Trash2 className="size-4" aria-hidden="true" /></button></>}
      </div>
    </li>
  )
}
