'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { adminFetch, errorText } from '@/lib/admin-client'
import { LIMITS, MOST_LINES, type SavedDetails } from '@/lib/pack-details'
import type { AdminProduct } from '@/lib/product-types'

const IDEAS = ['Batch number', 'Made on', 'Net weight', 'All ingredients', 'How to store', 'Suitable for', 'Importer', 'Licence number']
const COUNTRIES = ['Nepal', 'India', 'South Korea', 'France', 'Germany', 'Thailand', 'China', 'USA', 'United Kingdom', 'Malaysia', 'Bangladesh']

/** The window for everything that stands on the pack. Everybody in the team can open it. */
export default function AdminPackDetails({ product, products, onSaved, onClose }: { product: AdminProduct; products: AdminProduct[]; onSaved: (details: SavedDetails) => void; onClose: () => void }) {
  const old: SavedDetails = product.details || {}
  const [form, setForm] = useState({ maker: old.maker || '', distributor: old.distributor || '', country: old.country || '', expiry: old.expiry || '', warnings: old.warnings || '' })
  const [more, setMore] = useState(old.more || [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])

  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm({ ...form, [key]: event.target.value })
  const change = (index: number, part: Partial<{ label: string; value: string }>) => setMore(more.map((item, place) => (place === index ? { ...item, ...part } : item)))
  const known = (key: 'maker' | 'distributor') => [...new Set(products.map((item) => item.details?.[key]).filter((name): name is string => Boolean(name)))].sort()
  // Products of one brand mostly have the same maker and distributor, so nobody has to type them again.
  const like = product.brand && !form.maker && !form.distributor ? products.find((item) => item.id !== product.id && item.brand === product.brand && (item.details?.maker || item.details?.distributor)) : undefined

  async function save(event: FormEvent) {
    event.preventDefault()
    if (more.some((item) => Boolean(item.label.trim()) !== Boolean(item.value.trim()))) { setError('Each extra detail needs a name and a text. Fill in both, or remove the line.'); return }
    setBusy(true); setError('')
    try {
      const result = await adminFetch<{ details: SavedDetails }>('/api/admin/product-details', { method: 'PATCH', body: { id: product.id, seen: old.at || '', details: { ...form, more } } })
      onSaved(result.details)
    } catch (problem) { setError(errorText(problem)); setBusy(false) }
  }

  return (
    <dialog ref={dialog} aria-labelledby="pack-title" onClose={onClose} className="m-auto max-h-[92dvh] w-[min(94vw,42rem)] rounded-3xl bg-card p-0 text-foreground backdrop:bg-black/40">
      <form onSubmit={save} className="space-y-5 p-5 sm:p-7">
        <div><h2 id="pack-title" className="text-xl font-bold">Pack details</h2><p className="mt-1 text-sm text-muted-foreground">{product.name}. Copy them from the pack. Customers see everything you write here, and empty fields stay hidden.</p></div>
        {like && <button type="button" onClick={() => setForm({ ...form, maker: like.details?.maker || '', distributor: like.details?.distributor || '', country: form.country || like.details?.country || '' })} className="btn btn-outline btn-small">Same as other {product.brand} products</button>}
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="label">Maker<input maxLength={LIMITS.maker} list="known-makers" className="field" value={form.maker} onChange={set('maker')} placeholder="Company that makes it" /></label>
          <label className="label">Distributor<input maxLength={LIMITS.distributor} list="known-distributors" className="field" value={form.distributor} onChange={set('distributor')} placeholder="Company that brings it to Nepal" /></label>
          <label className="label">Made in<input maxLength={LIMITS.country} list="known-countries" className="field" value={form.country} onChange={set('country')} placeholder="Country" /></label>
          <label className="label">Expiry date<input type="month" min="2020-01" max="2099-12" pattern="20[0-9]{2}-[0-9]{2}" placeholder="2027-08" className="field" value={form.expiry} onChange={set('expiry')} /></label>
        </div>
        <datalist id="known-makers">{known('maker').map((name) => <option key={name} value={name} />)}</datalist>
        <datalist id="known-distributors">{known('distributor').map((name) => <option key={name} value={name} />)}</datalist>
        <datalist id="known-countries">{COUNTRIES.map((name) => <option key={name} value={name} />)}</datalist>
        <p className="text-xs text-muted-foreground">For the expiry date, use the pack that expires first, and change it when new stock comes.</p>
        <label className="label">Warnings<textarea rows={2} maxLength={LIMITS.warnings} className="field" value={form.warnings} onChange={set('warnings')} placeholder="For external use only. Keep away from eyes." /></label>
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold">Other details</legend>
          {more.map((item, index) => (
            <div key={index} className="grid grid-cols-[1fr_auto] gap-2 sm:grid-cols-[12rem_1fr_auto]">
              <input aria-label={`Name of detail ${index + 1}`} maxLength={LIMITS.label} list="detail-ideas" className="field mt-0" value={item.label} onChange={(event) => change(index, { label: event.target.value })} placeholder="Batch number" />
              <input aria-label={`Text of detail ${index + 1}`} maxLength={LIMITS.value} className="field order-3 col-span-2 mt-0 sm:order-none sm:col-span-1" value={item.value} onChange={(event) => change(index, { value: event.target.value })} placeholder="What the pack says" />
              <button type="button" aria-label={`Remove detail ${index + 1}`} onClick={() => setMore(more.filter((_, place) => place !== index))} className="btn btn-outline btn-small self-center"><X className="size-4" aria-hidden="true" /></button>
            </div>
          ))}
          <datalist id="detail-ideas">{IDEAS.map((name) => <option key={name} value={name} />)}</datalist>
          {more.length < MOST_LINES && <button type="button" onClick={() => setMore([...more, { label: '', value: '' }])} className="btn btn-outline btn-small"><Plus className="size-4" aria-hidden="true" />Add another detail</button>}
        </fieldset>
        {old.by && old.at && <p className="text-xs text-muted-foreground">Last changed by {old.by} on {new Date(old.at).toLocaleDateString('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'long' })}.</p>}
        {error && <p role="alert" className="note-error">{error}</p>}
        <div className="flex flex-wrap gap-2 border-t border-border pt-5"><button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save details'}</button><button type="button" onClick={onClose} className="btn btn-outline">Cancel</button></div>
      </form>
    </dialog>
  )
}
