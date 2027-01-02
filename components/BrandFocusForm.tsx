'use client'

import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { adminFetch, errorText } from '@/lib/admin-client'

type Brand = { slug: string; name: string; count: number }
const MOST = 6

/** Chooses the brands of the section "Brands to discover" on the home page. Every change is saved at once. */
export default function BrandFocusForm() {
  const [brands, setBrands] = useState<Brand[] | null>(null)
  const [focus, setFocus] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { adminFetch<{ brands: Brand[]; focus: string[] }>('/api/admin/brand-focus').then((data) => { setBrands(data.brands); setFocus(data.focus) }).catch((problem) => setError(errorText(problem))) }, [])
  const save = async (next: string[]) => {
    setBusy(true); setError('')
    try { setFocus((await adminFetch<{ focus: string[] }>('/api/admin/brand-focus', { method: 'PUT', body: { focus: next } })).focus) } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }
  const move = (from: number, to: number) => { const next = [...focus]; next.splice(to, 0, ...next.splice(from, 1)); save(next) }
  const round = 'grid size-9 place-items-center rounded-full border border-border hover:border-primary disabled:opacity-35'
  return (
    <section className="panel mb-6">
      <h2 className="text-lg font-semibold">Brands to discover</h2>
      <p className="mt-1 text-sm text-muted-foreground">These brands get a big box on the home page with their products. A tap opens all products of the brand. Choose up to {MOST}. Without a brand the home page does not show this section.</p>
      {error && <p role="alert" className="note-error mt-3">{error}</p>}
      {!brands && !error && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
      {brands && <>
        {!focus.length && <p className="mt-4 text-sm">No brand is chosen yet.</p>}
        <ol className="mt-4 space-y-2">{focus.map((slug, index) => { const brand = brands.find((item) => item.slug === slug), name = brand?.name || slug; return <li key={slug} className="flex items-center justify-between gap-3 rounded-xl border border-border py-2 pl-4 pr-2 text-sm"><span className="min-w-0"><b>{name}</b> <span className="text-muted-foreground">{brand ? `${brand.count} products` : 'No page any more, so it is not shown'}</span></span>
          <span data-edit className="flex shrink-0 gap-1"><button type="button" disabled={busy || !index} aria-label={`${name} earlier`} onClick={() => move(index, index - 1)} className={round}><ArrowLeft className="size-4" aria-hidden="true" /></button><button type="button" disabled={busy || index === focus.length - 1} aria-label={`${name} later`} onClick={() => move(index, index + 1)} className={round}><ArrowRight className="size-4" aria-hidden="true" /></button><button type="button" disabled={busy} aria-label={`Take ${name} away`} onClick={() => save(focus.filter((item) => item !== slug))} className={round}><X className="size-4" aria-hidden="true" /></button></span></li> })}</ol>
        {focus.length < MOST && <label data-edit className="label mt-4 max-w-md">Add a brand<select value="" disabled={busy} onChange={(event) => { if (event.target.value) save([...focus, event.target.value]) }} className="field"><option value="">Choose…</option>{brands.filter(({ slug }) => !focus.includes(slug)).map(({ slug, name, count }) => <option key={slug} value={slug}>{name} ({count} products)</option>)}</select></label>}
      </>}
    </section>
  )
}
