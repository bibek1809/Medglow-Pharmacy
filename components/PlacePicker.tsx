'use client'

import { useEffect, useMemo, useState } from 'react'
import { MapPin } from 'lucide-react'
import { findPlaces, OTHER_PLACE, placeName, PLACES_URL, type Place } from '@/lib/delivery-places'

/** The customer types a tole, town or district and chooses the nearest place a courier goes to. */
export default function PlacePicker({ value, onChange }: { value: string; onChange: (code: string) => void }) {
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [typed, setTyped] = useState('')
  useEffect(() => {
    let stopped = false
    fetch(PLACES_URL).then((response) => { if (!response.ok) throw new Error(); return response.json() }).then((list: Place[]) => { if (!stopped) setPlaces(list) }).catch(() => { if (!stopped) setFailed(true) })
    return () => { stopped = true }
  }, [])
  const found = useMemo(() => findPlaces(places || [], typed), [places, typed])
  const chosen = places?.find(([code]) => code === value)
  // A saved place that a courier no longer goes to has to be chosen again. Without the list, nobody is stopped from ordering.
  useEffect(() => {
    if (places && value && value !== OTHER_PLACE && !places.some(([code]) => code === value)) onChange('')
    if (failed && !value) onChange(OTHER_PLACE)
  }, [places, failed, value, onChange])

  const choose = (code: string) => { onChange(code); setTyped('') }
  if (failed) return null
  if (value) return (
    <div>
      <p className="text-sm font-medium">Nearest delivery place</p>
      <div className="mt-1.5 flex items-center justify-between gap-3 rounded-xl border border-primary bg-secondary px-4 py-2.5">
        <p className="flex min-w-0 items-center gap-2.5 text-secondary-foreground"><MapPin className="size-5 shrink-0" aria-hidden="true" /><span className="min-w-0 font-medium">{value === OTHER_PLACE ? 'My place is not in the list' : chosen ? placeName(chosen) : 'Loading…'}</span></p>
        <button type="button" onClick={() => onChange('')} className="btn btn-outline btn-small shrink-0">Change</button>
      </div>
      {value === OTHER_PLACE && <p className="mt-2 text-sm text-muted-foreground">Write your full address below, with the district. We call you to say if we can deliver there.</p>}
    </div>
  )
  return (
    <div>
      <label className="label" htmlFor="delivery-place">Nearest delivery place
        <input id="delivery-place" type="text" autoComplete="off" value={typed} placeholder="Type your tole, town or district" maxLength={60} aria-describedby="delivery-place-help"
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); if (found[0]) choose(found[0].place[0]) } }} className="field" />
      </label>
      <p id="delivery-place-help" role="status" className="mt-1.5 text-sm text-muted-foreground">{typed.trim().length < 2 ? 'For example Dadhikot, Pokhara or Itahari.' : !places ? 'Loading the places…' : found.length ? 'Choose the nearest one:' : /[^\x00-\x7f]/.test(typed) ? 'Please type the name in English letters.' : 'Nothing found. Try a bigger town near you or your district.'}</p>
      {typed.trim().length >= 2 && places && <ul className="mt-2 max-h-80 divide-y divide-border overflow-y-auto rounded-xl border border-border">
        {found.map(({ place, area }) => <li key={place[0]}><button type="button" onClick={() => choose(place[0])} className="flex min-h-12 w-full flex-col justify-center px-4 py-2 text-left hover:bg-muted"><span className="font-medium">{placeName(place)}</span><span className="text-sm text-muted-foreground">{area ? `Covers ${area}` : place[2] !== place[1] ? place[2] : place[4].split(', ').slice(0, 3).join(', ')}</span></button></li>)}
        <li><button type="button" onClick={() => choose(OTHER_PLACE)} className="min-h-12 w-full px-4 py-2 text-left text-sm font-medium text-primary hover:bg-muted">My place is not in the list</button></li>
      </ul>}
    </div>
  )
}
