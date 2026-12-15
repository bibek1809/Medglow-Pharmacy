'use client'

import { useEffect, useState, type FormEvent } from 'react'
import type { Product, ProductDepartment } from '@/lib/product-types'

type Draft = Omit<Product, 'id' | 'featured'> & { featured: boolean }
const emptyDraft: Draft = { externalId: '', slug: '', name: '', brand: '', department: 'skincare', category: '', keyIngredients: '', size: '', description: '', howToUse: '', image: '', price: null, currency: 'NPR', inStock: true, posCodes: '', featured: false }
const inputClass = 'w-full rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400'
const csvFields = ['id', 'slug', 'name', 'brand', 'department', 'category', 'keyIngredients', 'size', 'price', 'currency', 'inStock', 'description', 'howToUse', 'image', 'posCodes', 'featured'] as const

function csvEscape(value: unknown) { return `"${String(value ?? '').replace(/"/g, '""')}"` }
function sourceDepartment(value: ProductDepartment) { return value === 'baby-care' ? 'Baby Care' : 'Skin Care' }

export default function AdminCatalogueTab() {
  const [products, setProducts] = useState<Product[]>([])
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = async () => {
    const response = await fetch('/api/admin/catalog-products', { credentials: 'same-origin' })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Could not load product catalogue')
    setProducts(result.products || [])
  }
  useEffect(() => { refresh().catch((error) => setMessage(error.message)) }, [])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/admin/catalog-products', { method: editingId ? 'PATCH' : 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...draft, id: editingId }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Product save failed')
      setDraft(emptyDraft); setEditingId(null); await refresh(); setMessage('Product saved.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Product save failed') }
    finally { setBusy(false) }
  }

  const upload = async (file?: File) => {
    if (!file) return
    setBusy(true); setMessage('Uploading product image…')
    try {
      const body = new FormData(); body.set('file', file)
      const response = await fetch('/api/admin/product-image', { method: 'POST', credentials: 'same-origin', body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Upload failed')
      setDraft((value) => ({ ...value, image: result.url })); setMessage('Image uploaded. Save the product to finish.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Image upload failed') }
    finally { setBusy(false) }
  }

  const remove = async (id: string) => {
    if (!window.confirm('Delete this catalogue product?')) return
    const response = await fetch('/api/admin/catalog-products', { method: 'DELETE', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) })
    const result = await response.json()
    if (!response.ok) { setMessage(result.error || 'Delete failed'); return }
    await refresh()
  }

  const exportCsv = () => {
    const rows = products.map((product) => csvFields.map((key) => {
      if (key === 'id') return csvEscape(product.externalId || '')
      if (key === 'department') return csvEscape(sourceDepartment(product.department))
      return csvEscape(product[key])
    }).join(','))
    const url = URL.createObjectURL(new Blob([[csvFields.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'medglow-products.csv'; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importCsv = async (file?: File) => {
    if (!file) return
    setBusy(true); setMessage('Importing catalogue…')
    try {
      const body = new FormData(); body.set('file', file)
      const response = await fetch('/api/admin/catalog-products/import', { method: 'POST', credentials: 'same-origin', body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Import failed')
      await refresh(); setMessage(`Imported ${result.imported} products${result.rejected ? `; skipped ${result.rejected} invalid rows` : ''}.`)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Import failed') }
    finally { setBusy(false) }
  }

  const importBundled = async () => {
    setBusy(true); setMessage('Loading the supplied product data…')
    try {
      const body = new FormData(); body.set('source', 'bundled-json')
      const response = await fetch('/api/admin/catalog-products/import', { method: 'POST', credentials: 'same-origin', body })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Catalogue import failed')
      await refresh(); setMessage(`Imported ${result.imported} products from the bundled catalogue.`)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Catalogue import failed') }
    finally { setBusy(false) }
  }

  const beginEdit = (product: Product) => {
    setEditingId(product.id)
    setDraft({ ...product, featured: product.featured === true })
  }

  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold">Product catalogue</h2><p className="mt-1 text-sm text-slate-400">Manage the supplied product range, details, images and availability.</p></div><div className="flex flex-wrap gap-2"><label className="cursor-pointer rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-700">Import CSV/XLSX<input className="sr-only" type="file" accept=".csv,.xlsx" disabled={busy} onChange={(event) => { importCsv(event.target.files?.[0]); event.currentTarget.value = '' }} /></label><button type="button" onClick={importBundled} disabled={busy} className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-700 disabled:opacity-50">Load bundled 839 products</button><button type="button" onClick={exportCsv} className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-700">Export CSV</button></div></div>
    {message && <p role="status" className="rounded-lg border border-slate-600 bg-slate-800 p-3 text-sm text-slate-200">{message}</p>}
    <form onSubmit={save} className="grid gap-4 rounded-xl border border-slate-700 bg-slate-800 p-5 md:grid-cols-2">
      <label className="text-sm text-slate-300">Product name<input required maxLength={200} className={`${inputClass} mt-1`} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value, slug: draft.slug || event.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') })} /></label>
      <label className="text-sm text-slate-300">Brand<input maxLength={120} className={`${inputClass} mt-1`} value={draft.brand} onChange={(event) => setDraft({ ...draft, brand: event.target.value })} /></label>
      <label className="text-sm text-slate-300">Slug<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" className={`${inputClass} mt-1`} value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} /></label>
      <label className="text-sm text-slate-300">Department<select className={`${inputClass} mt-1`} value={draft.department} onChange={(event) => setDraft({ ...draft, department: event.target.value as ProductDepartment })}><option value="skincare">Skin care</option><option value="baby-care">Baby care</option></select></label>
      <label className="text-sm text-slate-300">Category<input maxLength={180} className={`${inputClass} mt-1`} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} placeholder="e.g. Sunscreen" /></label>
      <label className="text-sm text-slate-300">Size<input maxLength={120} className={`${inputClass} mt-1`} value={draft.size} onChange={(event) => setDraft({ ...draft, size: event.target.value })} placeholder="e.g. 50 ml" /></label>
      <label className="text-sm text-slate-300">Price (NPR)<input type="number" min="0" step="1" className={`${inputClass} mt-1`} value={draft.price ?? ''} onChange={(event) => setDraft({ ...draft, price: event.target.value ? Number(event.target.value) : null })} /></label>
      <label className="text-sm text-slate-300">Key ingredients<input maxLength={2000} className={`${inputClass} mt-1`} value={draft.keyIngredients} onChange={(event) => setDraft({ ...draft, keyIngredients: event.target.value })} /></label>
      <label className="text-sm text-slate-300 md:col-span-2">Description<textarea maxLength={4000} rows={3} className={`${inputClass} mt-1`} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
      <label className="text-sm text-slate-300 md:col-span-2">How to use<textarea maxLength={2000} rows={2} className={`${inputClass} mt-1`} value={draft.howToUse} onChange={(event) => setDraft({ ...draft, howToUse: event.target.value })} /></label>
      <label className="text-sm text-slate-300 md:col-span-2">Product image<input className="mt-2 block w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { upload(event.target.files?.[0]); event.currentTarget.value = '' }} /><input aria-label="Image URL" className={`${inputClass} mt-2`} value={draft.image} onChange={(event) => setDraft({ ...draft, image: event.target.value })} placeholder="Upload or paste an approved image URL" /></label>
      <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={draft.inStock} onChange={(event) => setDraft({ ...draft, inStock: event.target.checked })} />Listed in stock</label><label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={draft.featured} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} />Feature on homepage</label>
      <div className="flex gap-2 md:col-span-2"><button disabled={busy} className="rounded-lg bg-amber-400 px-5 py-2.5 font-semibold text-slate-950 disabled:opacity-50">{busy ? 'Working…' : editingId ? 'Save product' : 'Add product'}</button>{editingId && <button type="button" onClick={() => { setEditingId(null); setDraft(emptyDraft) }} className="rounded-lg border border-slate-600 px-5 py-2.5">Cancel edit</button>}</div>
    </form>
    <div className="overflow-x-auto rounded-xl border border-slate-700"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-800 text-slate-300"><tr><th className="p-3">Product</th><th className="p-3">Brand</th><th className="p-3">Department</th><th className="p-3">Category</th><th className="p-3">Price</th><th className="p-3">Actions</th></tr></thead><tbody>{products.map((product) => <tr key={product.id} className="border-t border-slate-700"><td className="p-3 font-medium">{product.name}</td><td className="p-3">{product.brand || '—'}</td><td className="p-3">{sourceDepartment(product.department)}</td><td className="p-3">{product.category || '—'}</td><td className="p-3">{product.price === null ? 'Ask for price' : `NPR ${product.price}`}</td><td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => beginEdit(product)} className="rounded border border-slate-500 px-3 py-1">Edit</button><button type="button" onClick={() => remove(product.id)} className="rounded border border-red-700 px-3 py-1 text-red-300">Delete</button></div></td></tr>)}{!products.length && <tr><td colSpan={6} className="p-6 text-center text-slate-400">No catalogue products yet.</td></tr>}</tbody></table></div>
  </section>
}
