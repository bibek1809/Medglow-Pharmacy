'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { MapPin } from 'lucide-react'
import { formatNPR } from '@/lib/product-types'
import { findPlaces, NO_DELIVERY, openPlaces, OTHER_PLACE, placeName, PLACES_URL, type Delivery, type Place } from '@/lib/delivery-places'

/** The places to choose from and what the delivery costs. Only loaded when the customer gets to the address. */
export function useDelivery(on: boolean) {
  const [courier, setCourier] = useState<Place[] | null>(null)
  const [delivery, setDelivery] = useState<Delivery | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    const get = async (url: string) => { const response = await fetch(url); if (!response.ok) throw new Error(); return response.json() }
    // Without the charges, the places still work: then the team tells the charge on the phone.
    const [list, own] = await Promise.all([get(PLACES_URL).catch(() => null), get('/api/delivery').catch(() => NO_DELIVERY)])
    setDelivery(own)
    if (list) setCourier(list); else setFailed(true)
  }, [])
  useEffect(() => { if (on) load() }, [on, load])
  const places = useMemo(() => (courier && delivery ? openPlaces(courier, delivery) : null), [courier, delivery])
  /** The server knows a newer charge than this page. */
  const setCharge = useCallback((code: string, charge: number | null) => setDelivery((value) => {
    const charges = { ...value?.charges }
    if (charge === null) delete charges[code]; else charges[code] = charge
    return { ...(value || NO_DELIVERY), charges }
  }), [])
  return { places, delivery: delivery || NO_DELIVERY, failed, load, setCharge }
}

const PAGE = 6

/** The covered areas in full, so that nobody has to guess. The one that was searched for comes first. */
function Areas({ place, match = '' }: { place: Place; match?: string }) {
  const rest = place[4].split(', ').filter((area) => area && area !== match).join(', ')
  if (!match && !rest) return place[2] !== place[1] ? <>{place[2]}</> : null
  return <>Covers {match && <strong className="font-semibold text-foreground">{match}</strong>}{match && rest ? ', ' : ''}{rest}</>
}

/** The customer types a tole, town or district, or looks through the places of a district. Each place shows its charge and areas. */
export default function PlacePicker({ value, onChange, places, failed, chargeOf }: { value: string; onChange: (code: string) => void; places: Place[] | null; failed: boolean; chargeOf: (code: string) => number | null }) {
  const [typed, setTyped] = useState('')
  const [district, setDistrict] = useState('Bhaktapur') // the shop is there
  const [shown, setShown] = useState(PAGE)
  const searching = typed.trim().length >= 2
  const found = useMemo(() => (searching ? findPlaces(places || [], typed) : (places || []).filter((place) => place[3] === district).map((place) => ({ place, area: '' }))), [places, typed, searching, district])
  const districts = useMemo(() => [...new Set((places || []).map((place) => place[3]))].sort(), [places])
  const chosen = places?.find(([code]) => code === value)
  // A saved place that a courier no longer goes to has to be chosen again. Without the list, nobody is stopped from ordering.
  useEffect(() => {
    if (places && value && value !== OTHER_PLACE && !places.some(([code]) => code === value)) onChange('')
    if (failed && !value) onChange(OTHER_PLACE)
  }, [places, failed, value, onChange])

  const choose = (code: string) => { onChange(code); setTyped(''); setShown(PAGE) }
  const price = (code: string) => { const charge = chargeOf(code); return charge === null ? 'By phone' : charge ? formatNPR(charge) : 'Free' }
  if (failed) return null
  if (value) return (
    <div>
      <p className="text-sm font-medium">Delivery place</p>
      <div className="mt-1.5 rounded-xl border border-primary bg-secondary px-4 py-3 text-secondary-foreground">
        <div className="flex items-start justify-between gap-3">
          <p className="flex min-w-0 items-start gap-2.5"><MapPin className="mt-0.5 size-5 shrink-0" aria-hidden="true" /><span className="min-w-0"><span className="block font-semibold">{value === OTHER_PLACE ? 'My place is not in the list' : chosen ? placeName(chosen) : 'Loading…'}</span>{chosen && <span className="block text-sm">Delivery: <strong>{price(value)}</strong></span>}</span></p>
          <button type="button" onClick={() => onChange('')} className="btn btn-outline btn-small shrink-0">Change</button>
        </div>
        {chosen && <p className="mt-2 text-sm leading-relaxed text-muted-foreground"><Areas place={chosen} /></p>}
      </div>
      {value === OTHER_PLACE && <p className="mt-2 text-sm text-muted-foreground">Write your full address below, with the district. We call you to say if we can deliver there.</p>}
    </div>
  )
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label" htmlFor="delivery-place">Search your delivery place
          <input id="delivery-place" type="text" autoComplete="off" value={typed} placeholder="Tole, town or district" maxLength={60} aria-describedby="delivery-place-help"
            onChange={(event) => { setTyped(event.target.value); setShown(PAGE) }}
            onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (searching && found[0]) choose(found[0].place[0]) } }} className="field" />
        </label>
        <label className="label">Or choose your district
          <select value={searching ? '' : district} onChange={(event) => { setDistrict(event.target.value); setTyped(''); setShown(PAGE) }} className="field">{searching && <option value="">Searching all districts</option>}{districts.map((name) => <option key={name} value={name}>{name}</option>)}</select>
        </label>
      </div>
      <p id="delivery-place-help" role="status" className="mt-3 text-sm text-muted-foreground">{!places ? 'Loading the places…' : found.length ? searching ? 'Choose the place nearest to you:' : `${found.length} ${found.length === 1 ? 'place' : 'places'} in ${district}. Choose the one nearest to you:` : /[^\x00-\x7f]/.test(typed) ? 'Please type the name in English letters.' : 'Nothing found. Try a bigger town near you or your district.'}</p>
      {places && <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
        {found.slice(0, shown).map(({ place, area }) => <li key={place[0]}><button type="button" onClick={() => choose(place[0])} className="w-full px-4 py-3 text-left first:rounded-t-xl hover:bg-muted"><span className="flex items-baseline justify-between gap-3"><span className="font-semibold">{placeName(place)}</span><span className="shrink-0 text-sm font-semibold text-primary">{price(place[0])}</span></span><span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground"><Areas place={place} match={area} /></span></button></li>)}
        {found.length > shown && <li><button type="button" onClick={() => setShown(found.length)} className="min-h-12 w-full px-4 py-2 text-left text-sm font-medium text-primary hover:bg-muted">Show {found.length - shown} more {found.length - shown === 1 ? 'place' : 'places'}</button></li>}
        <li><button type="button" onClick={() => choose(OTHER_PLACE)} className="min-h-12 w-full px-4 py-2 text-left text-sm font-medium text-primary hover:bg-muted">My place is not in the list</button></li>
      </ul>}
    </div>
  )
}
