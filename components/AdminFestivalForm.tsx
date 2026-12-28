'use client'

import { useState } from 'react'
import { FestivalBar, FestivalGarland, Motif } from '@/components/FestivalDecor'
import { COLOURS, nepalDay, NORMAL_PERCENT, PERCENTS, PICTURES, type ColourName, type OwnFestival, type PictureName } from '@/lib/festivals'

type Draft = Omit<OwnFestival, 'id'> & { percent: number }
const LABELS: Record<ColourName, string> = { red: 'Red', pink: 'Pink', orange: 'Orange', gold: 'Gold', green: 'Green', blue: 'Blue', purple: 'Purple' }

/** Makes or changes a festival of the team. The preview shows what customers will see. */
export default function FestivalForm({ old, oldPercent = NORMAL_PERCENT, busy, onSave, onClose }: { old?: OwnFestival; oldPercent?: number; busy: boolean; onSave: (own: Draft) => void; onClose: () => void }) {
  const [name, setName] = useState(old?.name || '')
  const [greeting, setGreeting] = useState(old?.greeting || '')
  const [start, setStart] = useState(old?.start || '')
  const [end, setEnd] = useState(old?.end || '')
  const [percent, setPercent] = useState(oldPercent)
  const [yearly, setYearly] = useState(old?.yearly || false)
  const [oldPicture, oldColour] = (old?.theme || 'flower+pink').split('+')
  const [picture, setPicture] = useState(oldPicture as PictureName)
  const [colour, setColour] = useState(oldColour as ColourName)
  const theme = `${picture}+${colour}`
  const words = greeting.trim() || `Happy ${name.trim() || 'festival'}`
  const [first, second] = COLOURS[colour].colours

  return (
    <form onSubmit={(event) => { event.preventDefault(); onSave({ name, greeting, theme, start, end, yearly, percent }) }}>
      <div inert><FestivalBar festival={{ key: 'preview', id: 'preview', name, greeting: words, theme, start: start || nepalDay(Date.now()), end: end || start || nepalDay(Date.now()), mode: 'on', percent }} /><FestivalGarland theme={theme} /></div>
      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <label className="label">Festival name<input required maxLength={40} value={name} onChange={(event) => setName(event.target.value)} placeholder="Mother's Day" className="field" /></label>
        <label className="label">Words on the website (optional)<input maxLength={80} value={greeting} onChange={(event) => setGreeting(event.target.value)} placeholder={words} className="field" /></label>
        <label className="label">First day<input type="date" required value={start} onChange={(event) => setStart(event.target.value)} className="field" /></label>
        <label className="label">Last day<input type="date" required min={start || undefined} value={end} onChange={(event) => setEnd(event.target.value)} className="field" /></label>
        <label className="label">Offer<select value={percent} onChange={(event) => setPercent(Number(event.target.value))} className="field">{PERCENTS.map((value) => <option key={value} value={value}>{value}% off</option>)}</select></label>
        <fieldset className="sm:col-span-2"><legend className="label mb-2">Picture</legend>
          <div className="flex flex-wrap gap-2">{(Object.keys(PICTURES) as PictureName[]).map((value) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-background px-3 text-sm has-checked:border-primary has-checked:ring-2 has-checked:ring-primary has-focus-visible:outline-2">
              <input type="radio" name="picture" value={value} checked={picture === value} onChange={() => setPicture(value)} className="sr-only" />
              <svg viewBox="0 0 24 28" className="h-6 w-5 shrink-0" aria-hidden="true"><Motif picture={value} colour={first} second={second} /></svg>{PICTURES[value][0]}
            </label>
          ))}</div>
        </fieldset>
        <fieldset className="sm:col-span-2"><legend className="label mb-2">Colour</legend>
          <div className="flex flex-wrap gap-2">{(Object.keys(COLOURS) as ColourName[]).map((value) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border bg-background px-3 text-sm has-checked:border-primary has-checked:ring-2 has-checked:ring-primary has-focus-visible:outline-2">
              <input type="radio" name="colour" value={value} checked={colour === value} onChange={() => setColour(value)} className="sr-only" />
              <span className="size-5 shrink-0 rounded-full" style={{ backgroundColor: COLOURS[value].bar }} aria-hidden="true" />{LABELS[value]}
            </label>
          ))}</div>
        </fieldset>
        <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2"><input type="checkbox" checked={yearly} onChange={(event) => setYearly(event.target.checked)} className="size-5 shrink-0" /><span>Every year on the same English dates. Leave this empty when the days change each year.</span></label>
        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <button type="submit" disabled={busy} className="btn btn-primary">{old ? 'Save changes' : 'Add festival'}</button>
          <button type="button" onClick={onClose} className="btn btn-outline">Cancel</button>
        </div>
      </div>
    </form>
  )
}
