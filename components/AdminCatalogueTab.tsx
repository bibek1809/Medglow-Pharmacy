'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Product, ProductDepartment } from '@/lib/product-types'

type Draft = Omit<Product, 'id' | 'featured'> & { featured: boolean }
const emptyDraft: Draft = { externalId: '', slug: '', name: '', brand: '', department: 'skincare', category: '', keyIngredients: '', size: '', description: '', howToUse: '', image: '', price: null, currency: 'NPR', inStock: true, posCodes: '', featured: false }
const inputClass = 'w-full rounded-lg border border-slate-600 bg-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400'
const csvFields = ['id', 'slug', 'name', 'brand', 'department', 'category', 'keyIngredients', 'size', 'price', 'currency', 'inStock', 'description', 'howToUse', 'image', 'posCodes', 'featured'] as const

function csvEscape(value: unknown) { return `"${String(value ?? '').replace(/"/g, '""')}"` }
function sourceDepartment(value: ProductDepartment) { return value === 'baby-care' ? 'Baby Care' : 'Skin Care' }

function makeSlug(name: string) { return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 180).replace(/-$/, '') }

/** Phone photos are often too big to upload: shrink them to 1200 px in the browser first. */
async function shrinkPhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(file) } catch { throw new Error(`${file.name}: this photo type cannot be read here. Use JPG, PNG or WebP.`) }
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not prepare the photo.')
  context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not prepare the photo.')), 'image/jpeg', 0.85))
}

async function sendPhoto(file: File, slug?: string): Promise<string> {
  const body = new FormData(); body.set('file', new File([await shrinkPhoto(file)], `${file.name.replace(/\.[^.]*$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' }))
  if (slug) body.set('slug', slug)
  const response = await fetch('/api/admin/product-image', { method: 'POST', credentials: 'same-origin', body })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || 'Photo upload failed')
  return result.url
}

export default function AdminCatalogueTab() {
  const [products, setProducts] = useState<Product[]>([])
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [onlyMissing, setOnlyMissing] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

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
      const image = await sendPhoto(file)
      setDraft((value) => ({ ...value, image })); setMessage(`Photo uploaded. Press ${editingId ? 'Save product' : 'Add product'} to finish.`)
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

  const syncImages = async () => {
    setBusy(true); setMessage('Linking product photos from Vercel Blob…')
    try {
      const response = await fetch('/api/admin/catalog-products/sync-images', { method: 'POST', credentials: 'same-origin' })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Photo upload failed')
      await refresh(); setMessage(`${result.photos} products have a photo in Blob. Newly linked: ${result.linked}. Copied from the website: ${result.uploaded}.${result.unmatched?.length ? ` Not linked, because the file name does not match a product: ${result.unmatched.slice(0, 10).join(', ')}${result.unmatched.length > 10 ? ` and ${result.unmatched.length - 10} more` : ''}.` : ''}${result.failed?.length ? ` Failed: ${result.failed.join(', ')}.` : ''}`)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Photo upload failed') }
    finally { setBusy(false) }
  }

  // Many photos at once: each file must be named after the product slug, e.g. aiwibi-shampoo-300-ml.jpg
  const uploadMany = async (files: File[]) => {
    if (!files.length) return
    setBusy(true)
    const bySlug = new Map(products.map((product) => [product.slug, product]))
    const problems: string[] = []
    let done = 0
    for (const [index, file] of files.entries()) {
      setMessage(`Uploading photo ${index + 1} of ${files.length}…`)
      const slug = file.name.replace(/\.[^.]*$/, '').toLowerCase()
      const product = bySlug.get(slug.replace(/--obf$/, ''))
      if (!product) { problems.push(`${file.name} (no product with that name)`); continue }
      try {
        const image = await sendPhoto(file, slug)
        const response = await fetch('/api/admin/catalog-products', { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...product, image }) })
        if (!response.ok) throw new Error('could not be linked')
        done += 1
      } catch (error) { problems.push(`${file.name} (${error instanceof Error ? error.message : 'failed'})`) }
    }
    await refresh().catch(() => undefined)
    setMessage(`${done} of ${files.length} photos added.${problems.length ? ` Problems: ${problems.slice(0, 10).join('; ')}${problems.length > 10 ? ` and ${problems.length - 10} more` : ''}.` : ''}`)
    setBusy(false)
  }

  const shown = products.filter((product) => (!onlyMissing || !product.image) && `${product.name} ${product.brand} ${product.category} ${product.posCodes}`.toLowerCase().includes(search.trim().toLowerCase()))

  const beginEdit = (product: Product) => {
    setEditingId(product.id)
    setDraft({ ...product, featured: product.featured === true })
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return <section className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-2xl font-bold">Product catalogue</h2><p className="mt-1 text-sm text-slate-400">Manage the supplied product range, details, images and availability.</p></div><div className="flex flex-wrap gap-2"><label className="cursor-pointer rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-700">Import CSV/XLSX<input className="sr-only" type="file" accept=".csv,.xlsx" disabled={busy} onChange={(event) => { importCsv(event.target.files?.[0]); event.currentTarget.value = '' }} /></label><button type="button" onClick={importBundled} disabled={busy} className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-700 disabled:opacity-50">Load bundled 839 products</button><label className="cursor-pointer rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-700">Upload many photos<input className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { uploadMany(Array.from(event.target.files || [])); event.currentTarget.value = '' }} /></label><button type="button" onClick={syncImages} disabled={busy} className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-700 disabled:opacity-50">Link photos from Blob</button><button type="button" onClick={exportCsv} className="rounded-lg border border-slate-600 px-4 py-2 text-sm hover:bg-slate-700">Export CSV</button></div></div>
    {message && <p role="status" className="rounded-lg border border-slate-600 bg-slate-800 p-3 text-sm text-slate-200">{message}</p>}
    <form ref={formRef} onSubmit={save} className="grid gap-4 rounded-xl border border-slate-700 bg-slate-800 p-5 md:grid-cols-2">
      <h3 className="text-lg font-semibold md:col-span-2">{editingId ? 'Edit product' : 'Add a new product'}</h3>
      <label className="text-sm text-slate-300">Product name<input required maxLength={200} className={`${inputClass} mt-1`} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value, slug: !editingId && (!draft.slug || draft.slug === makeSlug(draft.name)) ? makeSlug(event.target.value) : draft.slug })} /></label>
      <label className="text-sm text-slate-300">Brand<input maxLength={120} className={`${inputClass} mt-1`} value={draft.brand} onChange={(event) => setDraft({ ...draft, brand: event.target.value })} /></label>
      <label className="text-sm text-slate-300">Web address name (slug, filled in for you)<input required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" className={`${inputClass} mt-1`} value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} /></label>
      <label className="text-sm text-slate-300">Department<select className={`${inputClass} mt-1`} value={draft.department} onChange={(event) => setDraft({ ...draft, department: event.target.value as ProductDepartment })}><option value="skincare">Skin care</option><option value="baby-care">Baby care</option></select></label>
      <label className="text-sm text-slate-300">Category<input maxLength={180} className={`${inputClass} mt-1`} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} placeholder="e.g. Sunscreen" /></label>
      <label className="text-sm text-slate-300">Size<input maxLength={120} className={`${inputClass} mt-1`} value={draft.size} onChange={(event) => setDraft({ ...draft, size: event.target.value })} placeholder="e.g. 50 ml" /></label>
      <label className="text-sm text-slate-300">Price (NPR)<input type="number" min="0" step="1" className={`${inputClass} mt-1`} value={draft.price ?? ''} onChange={(event) => setDraft({ ...draft, price: event.target.value ? Number(event.target.value) : null })} /></label>
      <label className="text-sm text-slate-300">Key ingredients<input maxLength={2000} className={`${inputClass} mt-1`} value={draft.keyIngredients} onChange={(event) => setDraft({ ...draft, keyIngredients: event.target.value })} /></label>
      <label className="text-sm text-slate-300 md:col-span-2">Description<textarea maxLength={4000} rows={3} className={`${inputClass} mt-1`} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
      <label className="text-sm text-slate-300 md:col-span-2">How to use<textarea maxLength={2000} rows={2} className={`${inputClass} mt-1`} value={draft.howToUse} onChange={(event) => setDraft({ ...draft, howToUse: event.target.value })} /></label>
      <label className="text-sm text-slate-300 md:col-span-2">Product image<input className="mt-2 block w-full text-sm" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { upload(event.target.files?.[0]); event.currentTarget.value = '' }} /><input aria-label="Image URL" className={`${inputClass} mt-2`} value={draft.image} onChange={(event) => setDraft({ ...draft, image: event.target.value })} placeholder="Upload or paste an approved image URL" />{draft.image && <span className="mt-3 flex items-center gap-3"><img src={draft.image} alt="Preview of the product photo" className="size-28 rounded-lg bg-white object-contain" /><button type="button" onClick={() => setDraft({ ...draft, image: '' })} className="rounded border border-slate-500 px-3 py-1">Remove photo</button></span>}</label>
      <label className="text-sm text-slate-300 md:col-span-2">POS code (optional)<input maxLength={1000} className={`${inputClass} mt-1`} value={draft.posCodes} onChange={(event) => setDraft({ ...draft, posCodes: event.target.value })} placeholder="Code from the shop system" /></label>
      <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={draft.inStock} onChange={(event) => setDraft({ ...draft, inStock: event.target.checked })} />Listed in stock</label><label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={draft.featured} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} />Feature on homepage</label>
      <div className="flex gap-2 md:col-span-2"><button disabled={busy} className="rounded-lg bg-amber-400 px-5 py-2.5 font-semibold text-slate-950 disabled:opacity-50">{busy ? 'Working…' : editingId ? 'Save product' : 'Add product'}</button>{editingId && <button type="button" onClick={() => { setEditingId(null); setDraft(emptyDraft) }} className="rounded-lg border border-slate-600 px-5 py-2.5">Cancel edit</button>}</div>
    </form>
    <div className="flex flex-wrap items-center gap-4"><input aria-label="Search products" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, brand, category or POS code" className={`${inputClass} max-w-md`} /><label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={onlyMissing} onChange={(event) => setOnlyMissing(event.target.checked)} />Only products without a photo</label><span className="text-sm text-slate-400">{shown.length} of {products.length}</span></div>
    <div className="overflow-x-auto rounded-xl border border-slate-700"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-800 text-slate-300"><tr><th className="p-3">Photo</th><th className="p-3">Product</th><th className="p-3">Brand</th><th className="p-3">Department</th><th className="p-3">Category</th><th className="p-3">Price</th><th className="p-3">Actions</th></tr></thead><tbody>{shown.map((product) => <tr key={product.id} className="border-t border-slate-700"><td className="p-3">{product.image ? <img src={product.image} alt="" loading="lazy" className="size-12 rounded bg-white object-contain" /> : <span className="text-xs text-slate-500">None</span>}</td><td className="p-3 font-medium">{product.name}</td><td className="p-3">{product.brand || '—'}</td><td className="p-3">{sourceDepartment(product.department)}</td><td className="p-3">{product.category || '—'}</td><td className="p-3">{product.price === null ? 'Ask for price' : `NPR ${product.price}`}</td><td className="p-3"><div className="flex gap-2"><button type="button" onClick={() => beginEdit(product)} className="rounded border border-slate-500 px-3 py-1">Edit</button><button type="button" onClick={() => remove(product.id)} className="rounded border border-red-700 px-3 py-1 text-red-300">Delete</button></div></td></tr>)}{!shown.length && <tr><td colSpan={7} className="p-6 text-center text-slate-400">{products.length ? 'No products match.' : 'No catalogue products yet.'}</td></tr>}</tbody></table></div>
  </section>
}
