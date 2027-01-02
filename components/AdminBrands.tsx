'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import BrandFocusForm from '@/components/BrandFocusForm'
import PhotoField from '@/components/PhotoField'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'

type Brand = { id: string; name: string; logo_url: string; type?: string }
const EMPTY = { id: '', name: '', logo_url: '' }

export default function AdminBrands() {
  const [brands, setBrands] = useState<Brand[] | null>(null)
  const [draft, setDraft] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const load = useCallback(() => adminFetch<{ brand_listing: Brand[] }>('/api/admin/products').then((data) => setBrands((data.brand_listing || []).filter((brand) => (brand.type ?? 'brand') === 'brand'))).catch((problem) => { setError(errorText(problem)); setBrands((value) => value || []) }), [])
  useEffect(() => { load() }, [load])

  const run = async (work: () => Promise<unknown>, message: string) => {
    setBusy(true); setError(''); setDone('')
    try { await work(); await load(); setDone(message); return true } catch (problem) { setError(errorText(problem)); return false } finally { setBusy(false) }
  }
  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft.logo_url) { setError('Choose a logo first.'); return }
    const { id, ...values } = draft
    if (await run(() => adminFetch('/api/admin/products', { method: id ? 'PATCH' : 'POST', body: { ...values, ...(id ? { id } : {}), type: 'brand' } }), 'Brand saved.')) setDraft(EMPTY)
  }
  const remove = (brand: Brand) => { if (window.confirm(`Remove ${brand.name} from the home page? Its products stay in the shop.`)) run(() => adminFetch('/api/admin/products', { method: 'DELETE', body: { id: brand.id } }), 'Brand removed.') }

  return (
    <>
      <AdminHeading title="Brands" text="The brands on the home page." />
      <BrandFocusForm />
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {done && <p role="status" className="note-ok mb-4">{done}</p>}
      <form data-edit onSubmit={save} className="panel space-y-4">
        <h2 className="text-lg font-semibold">{draft.id ? 'Change brand' : 'Add a brand logo'}</h2>
        <p className="!mt-1 text-sm text-muted-foreground">For “Shop by brand” on the home page.</p>
        <label className="label">Brand name, the same as on the products<input required maxLength={200} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="CeraVe" className="field max-w-md" /></label>
        <PhotoField label="Logo on a white background" value={draft.logo_url} onChange={(logo_url) => setDraft((value) => ({ ...value, logo_url }))} onError={setError} />
        <div className="flex gap-2"><button type="submit" disabled={busy} className="btn btn-primary">{draft.id ? 'Save brand' : 'Add brand'}</button>{draft.id && <button type="button" onClick={() => setDraft(EMPTY)} className="btn btn-outline">Cancel</button>}</div>
      </form>
      <h2 className="mb-3 mt-9 text-lg font-semibold">On the home page</h2>
      {!brands ? <p className="text-muted-foreground">Loading…</p> : !brands.length ? <AdminEmpty>No logos yet. Until you add some, the home page shows the brand names from your products.</AdminEmpty> : <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{brands.map((brand) => <li key={brand.id} className="rounded-2xl border border-border bg-card p-4"><img src={brand.logo_url} alt="" loading="lazy" className="mx-auto h-20 w-full object-contain" /><p className="mt-3 truncate text-center font-medium">{brand.name}</p><div data-edit className="mt-3 flex justify-center gap-2"><button type="button" onClick={() => { setDraft({ id: brand.id, name: brand.name, logo_url: brand.logo_url }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="btn btn-outline btn-small">Edit</button><button type="button" disabled={busy} onClick={() => remove(brand)} className="btn btn-danger btn-small">Remove</button></div></li>)}</ul>}
    </>
  )
}
