'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Grid2x2, ImagePlus, List, Plus } from 'lucide-react'
import AdminPackDetails from '@/components/AdminPackDetails'
import AdminPhotoViewer, { canRemovePhoto } from '@/components/AdminPhotoViewer'
import PhotoField from '@/components/PhotoField'
import { AdminEmpty, AdminHeading, useCanEdit, useOnlyDetails } from '@/components/AdminShell'
import { adminFetch, csvCell, downloadCsv, errorText, sendPhoto } from '@/lib/admin-client'
import { expiryState, expiryText } from '@/lib/pack-details'
import { departmentLabel, formatNPR, type AdminProduct, type Product, type ProductDepartment } from '@/lib/product-types'

type Draft = Omit<Product, 'id' | 'featured' | 'details'> & { featured: boolean }
const EMPTY: Draft = { externalId: '', slug: '', name: '', brand: '', department: 'skincare', category: '', keyIngredients: '', size: '', description: '', howToUse: '', image: '', price: null, currency: 'NPR', inStock: true, posCodes: '', featured: false }
const CSV_FIELDS = ['id', 'slug', 'name', 'brand', 'department', 'category', 'keyIngredients', 'size', 'price', 'currency', 'inStock', 'description', 'howToUse', 'image', 'posCodes', 'featured'] as const
const FILTERS = [['', 'All'], ['photo', 'With photo'], ['no-photo', 'No photo'], ['out', 'Out of stock'], ['featured', 'On home page'], ['no-maker', 'No maker yet'], ['expiry', 'Expiry soon or past']] as const
const PAGE_SIZE = 30
const fits = (product: AdminProduct, filter: string) => (filter === 'photo' ? Boolean(product.photo) : filter === 'no-photo' ? !product.photo : filter === 'out' ? !product.inStock : filter === 'featured' ? product.featured === true : filter === 'no-maker' ? !product.details?.maker : filter === 'expiry' ? Boolean(expiryState(product.details?.expiry)) : true)

type SyncResult = { photos: number; linked: number; unmatched?: string[]; failed?: string[] }

function makeSlug(name: string) { return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 180).replace(/-$/, '') }
const few = (list: string[]) => `${list.slice(0, 10).join(', ')}${list.length > 10 ? ` and ${list.length - 10} more` : ''}`

export default function AdminCatalogueTab() {
  const [products, setProducts] = useState<AdminProduct[] | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [visible, setVisible] = useState(PAGE_SIZE)
  const [pictures, setPictures] = useState(false) // big pictures instead of the list
  const [viewing, setViewing] = useState<{ ids: string[]; index: number } | null>(null) // the open photo, and the products to page through
  const [packing, setPacking] = useState<AdminProduct | null>(null) // the product whose pack details are open
  const dialog = useRef<HTMLDialogElement>(null)
  const canEdit = useCanEdit(), onlyDetails = useOnlyDetails()

  const refresh = () => adminFetch<{ products: AdminProduct[] }>('/api/admin/catalog-products').then((data) => setProducts(data.products || []))
  useEffect(() => {
    refresh().catch((problem) => { setError(errorText(problem)); setProducts([]) })
    const params = new URLSearchParams(window.location.search) // links from the Today page
    setFilter(params.get('show') || '')
    if (params.get('new') && canEdit && !onlyDetails) setOpen(true)
  }, [])
  useEffect(() => { if (open && !dialog.current?.open) dialog.current?.showModal(); if (!open) dialog.current?.close() }, [open])
  useEffect(() => { setVisible(PAGE_SIZE) }, [search, filter])

  const run = async (start: string, work: () => Promise<string>) => {
    setBusy(true); setError(''); setMessage(start)
    try { setMessage(await work()); return true } catch (problem) { setMessage(''); setError(errorText(problem)); return false } finally { setBusy(false) }
  }

  const startNew = () => { setEditingId(null); setDraft(EMPTY); setError(''); setOpen(true) }
  const startEdit = ({ photo: _photo, details: _details, ...product }: AdminProduct) => { setEditingId(product.id); setDraft({ ...product, featured: product.featured === true }); setError(''); setOpen(true) }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const saved = await run('Saving…', async () => {
      await adminFetch('/api/admin/catalog-products', { method: editingId ? 'PATCH' : 'POST', body: { ...draft, id: editingId } })
      await refresh()
      return `${draft.name} is saved.`
    })
    if (saved) setOpen(false)
  }

  // One tap on the list changes stock straight away.
  const toggleStock = (product: AdminProduct) => run('Saving…', async () => {
    await adminFetch('/api/admin/catalog-products', { method: 'PATCH', body: { id: product.id, inStock: !product.inStock } })
    setProducts((list) => list?.map((item) => (item.id === product.id ? { ...item, inStock: !product.inStock } : item)) || null)
    return `${product.name} is now ${product.inStock ? 'out of stock' : 'in stock'}.`
  })

  // A photo is saved the moment it is chosen.
  const savePhoto = (product: AdminProduct, file: File) => run(`Saving the photo of ${product.name}…`, async () => {
    const image = await sendPhoto(file)
    await adminFetch('/api/admin/catalog-products', { method: 'PATCH', body: { id: product.id, image } })
    setProducts((list) => list?.map((item) => (item.id === product.id ? { ...item, image, photo: image } : item)) || null)
    return `The photo of ${product.name} is saved.`
  })
  const removePhoto = (product: AdminProduct) => {
    if (!window.confirm(`Take this photo off ${product.name}?`)) return
    run('Saving…', async () => {
      await adminFetch('/api/admin/catalog-products', { method: 'PATCH', body: { id: product.id, image: '' } })
      await refresh()
      return `The photo of ${product.name} is taken off.`
    })
  }

  const remove = async (product: Product) => {
    if (!window.confirm(`Delete ${product.name}? This cannot be undone. To hide it for a while, mark it out of stock instead.`)) return
    await run('Deleting…', async () => { await adminFetch('/api/admin/catalog-products', { method: 'DELETE', body: { id: product.id } }); await refresh(); return `${product.name} is deleted.` })
  }

  const exportCsv = () => downloadCsv('medglow-products.csv', [CSV_FIELDS.join(','), ...(products || []).map((product) => CSV_FIELDS.map((key) => csvCell(key === 'id' ? product.externalId : key === 'department' ? (product.department === 'baby-care' ? 'Baby Care' : 'Skin Care') : product[key])).join(','))])

  const importList = (file?: File) => run('Adding products…', async () => {
    const body = new FormData()
    if (file) body.set('file', file)
    else body.set('source', 'bundled-json')
    const result = await adminFetch<{ imported: number; rejected?: number }>('/api/admin/catalog-products/import', { method: 'POST', body })
    await refresh()
    return `${result.imported} products added or updated.${result.rejected ? ` ${result.rejected} rows had a mistake and were skipped.` : ''}`
  })

  const updateWebsite = () => run('Updating the website…', async () => {
    await adminFetch('/api/admin/refresh', { method: 'POST' })
    await refresh()
    return 'The website now shows the newest prices and products on every page.'
  })

  const linkPhotos = () => run('Looking for photos in storage…', async () => {
    const result = await adminFetch<SyncResult>('/api/admin/catalog-products/sync-images', { method: 'POST' })
    await refresh()
    return `${result.photos} products have a photo in storage. ${result.linked} changed now.${result.unmatched?.length ? ` These file names do not match a product: ${few(result.unmatched)}.` : ''}${result.failed?.length ? ` These failed: ${few(result.failed)}.` : ''}`
  })

  // Many photos at once: each file is named after the product, e.g. aiwibi-shampoo-300-ml.jpg
  const uploadMany = (files: File[]) => files.length && run('Uploading photos…', async () => {
    const bySlug = new Map((products || []).map((product) => [product.slug, product]))
    const problems: string[] = []
    const waiting = [...files]
    let done = 0
    // Two at a time. The website finds every photo by its name, so the products are linked once, at the end.
    const worker = async () => {
      for (let file = waiting.shift(); file; file = waiting.shift()) {
        const slug = file.name.replace(/\.[^.]*$/, '').toLowerCase()
        if (!bySlug.has(slug.replace(/--obf$/, ''))) { problems.push(`${file.name} (no product with that name)`); continue }
        try { await sendPhoto(file, slug); done += 1 } catch (problem) { problems.push(`${file.name} (${errorText(problem)})`) }
        setMessage(`Uploading photos: ${done} of ${files.length} done…`)
      }
    }
    await Promise.all([worker(), worker()])
    if (done) await adminFetch('/api/admin/catalog-products/sync-images', { method: 'POST' })
    await refresh()
    return `${done} of ${files.length} photos added.${problems.length ? ` Not added: ${few(problems)}.` : ''}`
  })

  const term = search.trim().toLowerCase()
  const shown = (products || []).filter((product) => fits(product, filter) && `${product.name} ${product.brand} ${product.category} ${product.posCodes}`.toLowerCase().includes(term))
  const view = (product: AdminProduct) => { setError(''); const ids = shown.map((item) => item.id); setViewing({ ids, index: ids.indexOf(product.id) }) }
  const viewed = viewing && products?.find((product) => product.id === viewing.ids[viewing.index])
  const editing = editingId ? products?.find((product) => product.id === editingId) : undefined
  const picture = (product: AdminProduct, className: string) => product.photo
    ? <button type="button" onClick={() => view(product)} aria-label={`See the photo of ${product.name}`} className={`${className} shrink-0 overflow-hidden rounded-xl border border-border bg-white p-1 transition hover:border-primary`}><img src={product.photo} alt="" loading="lazy" className="size-full object-contain" /></button>
    : !canEdit ? <span className={`${className} flex shrink-0 items-center justify-center rounded-xl border border-border bg-muted text-center text-xs text-muted-foreground`}>No photo</span>
    : <label title="Add a photo" className={`${className} flex shrink-0 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-input bg-muted text-center text-xs font-medium text-muted-foreground transition focus-within:outline-2 focus-within:outline-ring hover:border-primary hover:text-primary ${busy ? 'opacity-50' : ''}`}><ImagePlus className="size-5" aria-hidden="true" />Add photo<span className="sr-only"> of {product.name}</span><input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) savePhoto(product, file); event.currentTarget.value = '' }} className="sr-only" /></label>
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => ({ ...current, [key]: value }))
  const known = (key: 'brand' | 'category') => [...new Set((products || []).map((product) => product[key]).filter(Boolean))].sort()

  return (
    <>
      <AdminHeading title="Products" text={products ? `${products.length} products in your shop` : 'Loading products…'}>
        {!onlyDetails && <><button data-edit type="button" onClick={updateWebsite} disabled={busy} className="btn btn-outline">Update website now</button>
        <button data-edit type="button" onClick={startNew} className="btn btn-primary"><Plus className="size-4" aria-hidden="true" />Add product</button></>}
      </AdminHeading>
      {!open && error && <p role="alert" className="note-error mb-4">{error}</p>}
      {message && <p role="status" className="note-ok mb-4">{message}</p>}

      {products && !products.length && !error && !onlyDetails && <div data-edit className="panel mb-5"><p className="font-semibold">Your product list is empty</p><p className="mt-1 text-muted-foreground">Add the MedGlow list with one click. You can change every product later.</p><button type="button" disabled={busy} onClick={() => importList()} className="btn btn-primary mt-4">Add the MedGlow product list</button></div>}

      <div className="mb-5 space-y-3">
        <input type="search" aria-label="Search products" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, brand or POS code" className="field mt-0" />
        <div className="flex flex-wrap items-center gap-2">{FILTERS.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className="chip">{label}{products && <span className="tabular-nums opacity-70">{products.filter((product) => fits(product, value)).length}</span>}</button>)}<button type="button" onClick={() => setPictures(!pictures)} className="btn btn-outline btn-small ml-auto">{pictures ? <List className="size-4" aria-hidden="true" /> : <Grid2x2 className="size-4" aria-hidden="true" />}{pictures ? 'Show as list' : 'Show big pictures'}</button></div>
      </div>

      {products && products.length > 0 && !shown.length && <AdminEmpty>No products match.</AdminEmpty>}
      {pictures ? <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.slice(0, visible).map((product) => (
          <li key={product.id} className="rounded-2xl border border-border bg-card p-2.5">
            {picture(product, 'aspect-square w-full')}
            <button type="button" disabled={!canEdit} onClick={() => startEdit(product)} className="mt-2 block w-full rounded-lg px-1 text-left hover:text-primary"><span className="line-clamp-2 text-sm font-medium">{product.name}</span><span className="block text-sm text-muted-foreground">{formatNPR(product.price, product.currency)}{product.inStock ? '' : ' · Out of stock'}</span></button>
            <button type="button" onClick={() => setPacking(product)} className="btn btn-outline btn-small mt-2 w-full">Pack details</button>
          </li>
        ))}
      </ul> : <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {shown.slice(0, visible).map((product) => (
          <li key={product.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-3.5 sm:flex-nowrap">
            {picture(product, 'size-20')}
            <button type="button" disabled={!canEdit} onClick={() => startEdit(product)} className="flex min-w-0 flex-1 basis-40 items-center text-left">
              <span className="min-w-0"><span className="line-clamp-2 font-medium">{product.name}</span><span className="block truncate text-sm text-muted-foreground">{formatNPR(product.price, product.currency)} · {product.brand || departmentLabel(product.department)}{product.featured ? ' · Home page' : ''}</span>{expiryState(product.details?.expiry) && <span className="block text-sm font-medium text-red-800">{expiryState(product.details?.expiry) === 'past' ? 'Expired: ' : 'Expires: '}{expiryText(product.details!.expiry!)}</span>}</span>
            </button>
            <button type="button" role="switch" aria-checked={product.inStock} aria-label={`${product.name} in stock`} disabled={busy || !canEdit} onClick={() => toggleStock(product)} className={`btn btn-small ${product.inStock ? 'bg-secondary text-secondary-foreground' : 'bg-red-50 text-red-800'}`}>{product.inStock ? 'In stock' : 'Out of stock'}</button>
            <button type="button" onClick={() => { setError(''); setPacking(product) }} aria-label={`Pack details of ${product.name}`} className="btn btn-outline btn-small">Pack details</button>
            <button data-edit type="button" onClick={() => startEdit(product)} className="btn btn-outline btn-small">Edit</button>
          </li>
        ))}
      </ul>}
      {visible < shown.length && <div className="mt-5 text-center"><button type="button" onClick={() => setVisible((count) => count + PAGE_SIZE)} className="btn btn-outline">Show more ({shown.length - visible} left)</button></div>}

      {!onlyDetails && <details data-edit className="panel mt-8">
        <summary className="font-semibold">Change many products at once</summary>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Name each photo file after the product’s web address, for example <code className="rounded bg-muted px-1.5 py-0.5">aiwibi-shampoo-300-ml.jpg</code>. If you put photos into the storage yourself, press “Find photos in storage”.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <label className="btn btn-outline btn-small cursor-pointer">Upload many photos<input className="sr-only" type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { uploadMany(Array.from(event.target.files || [])); event.currentTarget.value = '' }} /></label>
          <button type="button" onClick={linkPhotos} disabled={busy} className="btn btn-outline btn-small">Find photos in storage</button>
          <label className="btn btn-outline btn-small cursor-pointer">Import Excel or CSV<input className="sr-only" type="file" accept=".csv,.xlsx" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) importList(file); event.currentTarget.value = '' }} /></label>
          <button type="button" onClick={exportCsv} className="btn btn-outline btn-small">Download list</button>
          <button type="button" disabled={busy} onClick={() => { if (window.confirm('Load the MedGlow product list again? Prices and other changes you made to those products will be replaced.')) importList() }} className="btn btn-outline btn-small">Reload MedGlow list</button>
        </div>
      </details>}

      {viewed && viewing && <AdminPhotoViewer product={viewed} place={`${viewing.index + 1} of ${viewing.ids.length}`} busy={busy} error={error} onStep={viewing.ids.length > 1 ? (step) => { setError(''); setViewing({ ...viewing, index: (viewing.index + step + viewing.ids.length) % viewing.ids.length }) } : null} onPhoto={(file) => savePhoto(viewed, file)} onRemove={() => removePhoto(viewed)} onEdit={() => { setViewing(null); startEdit(viewed) }} onClose={() => setViewing(null)} />}

      {packing && <AdminPackDetails key={packing.id} product={packing} products={products || []} onClose={() => setPacking(null)} onSaved={(details) => { setProducts((list) => list?.map((item) => (item.id === packing.id ? { ...item, details } : item)) || null); setPacking(null); setError(''); setMessage(`The pack details of ${packing.name} are saved.`) }} />}

      <dialog ref={dialog} aria-labelledby="product-form-title" onClose={() => setOpen(false)} className="m-auto max-h-[92dvh] w-[min(94vw,42rem)] rounded-3xl bg-card p-0 text-foreground backdrop:bg-black/40">
        <form onSubmit={save} className="space-y-5 p-5 sm:p-7">
          <h2 id="product-form-title" className="text-xl font-bold">{editingId ? 'Edit product' : 'Add a product'}</h2>
          <PhotoField label="Photo on a white background" value={draft.image} shown={draft.image || (editing && !canRemovePhoto(editing.image) ? editing.photo : '')} removable={canRemovePhoto(draft.image)} onChange={(image) => set('image', image)} onError={setError} />
          <label className="label">Product name<input required maxLength={200} className="field" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value, slug: !editingId && (!draft.slug || draft.slug === makeSlug(draft.name)) ? makeSlug(event.target.value) : draft.slug })} /></label>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="label">Price in rupees{onlyDetails && <span className="font-normal text-muted-foreground"> (only an admin)</span>}<input disabled={onlyDetails} type="number" min="0" step="1" inputMode="numeric" className="field disabled:opacity-60" value={draft.price ?? ''} onChange={(event) => set('price', event.target.value ? Number(event.target.value) : null)} /></label>
            <label className="label">Size<input maxLength={120} className="field" value={draft.size} onChange={(event) => set('size', event.target.value)} placeholder="50 ml" /></label>
            <label className="label">Brand<input maxLength={120} list="known-brands" className="field" value={draft.brand} onChange={(event) => set('brand', event.target.value)} /></label>
            <label className="label">Department<select className="field" value={draft.department} onChange={(event) => set('department', event.target.value as ProductDepartment)}><option value="skincare">Skin care</option><option value="baby-care">Baby care</option></select></label>
            <label className="label sm:col-span-2">Type<input maxLength={180} list="known-types" className="field" value={draft.category} onChange={(event) => set('category', event.target.value)} placeholder="Sunscreen" /></label>
          </div>
          <datalist id="known-brands">{known('brand').map((name) => <option key={name} value={name} />)}</datalist>
          <datalist id="known-types">{known('category').map((name) => <option key={name} value={name} />)}</datalist>
          <label className="label">Description<textarea maxLength={4000} rows={3} className="field" value={draft.description} onChange={(event) => set('description', event.target.value)} /></label>
          <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm font-medium">
            <label className="flex items-center gap-2.5"><input type="checkbox" className="size-4 accent-primary" checked={draft.inStock} onChange={(event) => set('inStock', event.target.checked)} />In stock</label>
            {!onlyDetails && <label className="flex items-center gap-2.5"><input type="checkbox" className="size-4 accent-primary" checked={draft.featured} onChange={(event) => set('featured', event.target.checked)} />Show on home page</label>}
          </div>
          <details className="rounded-xl bg-muted p-4">
            <summary className="text-sm font-semibold">More details</summary>
            <div className="mt-4 space-y-4">
              <label className="label">How to use<textarea maxLength={2000} rows={2} className="field" value={draft.howToUse} onChange={(event) => set('howToUse', event.target.value)} /></label>
              <label className="label">Key ingredients<input maxLength={2000} className="field" value={draft.keyIngredients} onChange={(event) => set('keyIngredients', event.target.value)} /></label>
              {!onlyDetails && <><label className="label">POS code<input maxLength={1000} className="field" value={draft.posCodes} onChange={(event) => set('posCodes', event.target.value)} /></label>
              <label className="label">Web address name<input required pattern="[a-z0-9]+(-[a-z0-9]+)*" title="Small letters, numbers and dashes only" className="field" value={draft.slug} onChange={(event) => set('slug', event.target.value)} /></label>
              <p className="text-xs text-muted-foreground">Filled in for you. Do not change it later, because Google and customers use the old link.</p></>}
            </div>
          </details>
          <p className="text-sm text-muted-foreground">Maker, distributor, expiry date and warnings: save the product, then press “Pack details” in the list.</p>
          {error && <p role="alert" className="note-error">{error}</p>}
          <div className="flex flex-wrap gap-2 border-t border-border pt-5"><button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save product'}</button><button type="button" onClick={() => setOpen(false)} className="btn btn-outline">Cancel</button>{editingId && !onlyDetails && <button type="button" disabled={busy} onClick={() => { const product = products?.find((item) => item.id === editingId); setOpen(false); if (product) remove(product) }} className="btn btn-danger ml-auto">Delete</button>}</div>
        </form>
      </dialog>
    </>
  )
}
