'use client'

import { useEffect, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { adminFetch, errorText } from '@/lib/admin-client'
import { WHO_KEY } from '@/lib/order-steps'
import PlacePicker, { useDelivery } from '@/components/PlacePicker'
import { chargeFor, joinLocation, NOT_IN_LIST, OTHER_PLACE, placeName } from '@/lib/delivery-places'
import { CHANNEL_NAMES, chatName, SOCIAL_CHANNELS, type Chat, type SocialChannel } from '@/lib/chat-types'
import { normalizePhone } from '@/lib/form-input'
import { canOrder, formatNPR, type Product } from '@/lib/product-types'

/** Puts an order into Orders that a customer sent as a normal message or told on the phone. With `chat`, the order belongs to that chat in Messages. */
export default function OrderForm({ chat, from = 'whatsapp', accepted = true, onClose, onSaved }: { chat?: Chat; from?: SocialChannel; accepted?: boolean; onClose: () => void; onSaved: (message: string, summary?: string) => void }) {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [lines, setLines] = useState<{ product: Product; quantity: number }[]>([])
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({ name: chat?.contact_name || '', phone: normalizePhone(chat?.contact_phone)?.slice(3) || '', location: '', place: '', note: '', charge: null as string | null })
  const [channel, setChannel] = useState<SocialChannel | 'website'>(from)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { adminFetch<{ products: Product[] }>('/api/products').then((data) => setProducts((data.products || []).filter(canOrder))).catch((problem) => { setError(errorText(problem)); setProducts([]) }) }, [])

  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const found = words.length ? (products || []).filter((product) => { const text = `${product.name} ${product.brand || ''}`.toLowerCase(); return words.every((word) => text.includes(word)) && !lines.some((line) => line.product.id === product.id) }).slice(0, 8) : []
  const change = (id: string, by: number) => setLines((current) => current.map((line) => (line.product.id === id ? { ...line, quantity: Math.min(20, line.quantity + by) } : line)).filter((line) => line.quantity > 0))
  const total = lines.reduce((sum, line) => sum + (line.product.price || 0) * line.quantity, 0)
  const { places, delivery, failed: noPlaces } = useDelivery(true)
  // The charge of the chosen place, until somebody writes another one.
  const listCharge = chargeFor(delivery, form.place, total), charge = form.charge ?? (form.place && listCharge !== null ? String(listCharge) : '')

  async function save() {
    if (!lines.length) { setError('Choose at least one product.'); return }
    if (!normalizePhone(form.phone)) { setError('Enter a valid mobile number, for example 98XXXXXXXX.'); return }
    if (!form.place) { setError('Choose the delivery place.'); document.getElementById('delivery-place')?.focus(); return }
    const place = places?.find(([code]) => code === form.place)
    const location = joinLocation(form.location.trim(), place ? placeName(place) : form.place === OTHER_PLACE && !noPlaces ? NOT_IN_LIST : '')
    setBusy(true); setError('')
    try {
      const { number, total: saved } = await adminFetch<{ number: string; total: number }>('/api/admin/orders', { method: 'POST', body: { who: sessionStorage.getItem(WHO_KEY) || '', name: form.name, phone: form.phone, note: form.note, location, charge: charge.trim() === '' ? null : Number(charge), channel, chatId: chat?.id, items: lines.map(({ product, quantity }) => ({ slug: product.slug, quantity })) } })
      const delivery = charge.trim() === '' ? null : Number(charge)
      onSaved(`Order ${number} is saved, products ${formatNPR(saved)}.${accepted ? '' : ' It waits in Orders until somebody accepts it.'}`, [
        `Namaste ${form.name.trim()}, this is your order ${number}:`, '',
        ...lines.map(({ product, quantity }) => `• ${product.name} × ${quantity}: ${formatNPR((product.price || 0) * quantity)}`),
        ...(delivery === null ? [`Products: ${formatNPR(saved)}. We tell you the delivery charge.`] : [`Delivery: ${delivery ? formatNPR(delivery) : 'free'}`, `Total: ${formatNPR(saved + delivery)}`]), '',
        `Address: ${[form.location.trim(), place ? placeName(place) : ''].filter(Boolean).join(', ')}`, `Phone: ${form.phone.trim()}`, '', 'Is everything correct?',
      ].join('\n'))
    } catch (problem) { setError(errorText(problem)); setBusy(false) }
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); save() }} className="panel mb-5">
      <h2 className="text-lg font-semibold">{chat ? `Order for ${chatName(chat)}` : 'Add an order'}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{chat ? `Ask the customer for everything that is missing here. ${accepted ? 'It is saved as accepted.' : 'It waits in Orders until somebody accepts it.'}` : `For a customer who wrote on TikTok, WhatsApp or another app, or called, without ordering on the website.${accepted ? ' It is saved as accepted.' : ' It waits in Orders until somebody accepts it.'}`}</p>
      <div className={`mt-4 grid gap-4 ${chat ? '[&>*]:!col-span-1 min-w-0' : 'sm:grid-cols-2'}`}>
        <label className="label">Customer name<input required minLength={2} maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="field" /></label>
        <label className="label">Mobile number<input required inputMode="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="98XXXXXXXX" className="field" /></label>
        <div className="sm:col-span-2"><PlacePicker chargeOf={(code) => chargeFor(delivery, code, total)} places={places} failed={noPlaces} value={form.place} onChange={(place) => setForm((now) => ({ ...now, place, charge: null }))} /></div>
        <label className="label sm:col-span-2">Address: area, tole and ward<input required minLength={3} maxLength={200} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} className="field" /></label>
        <div className="sm:col-span-2">
          <label className="label">Products<input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault() }} placeholder={products ? 'Type a product name' : 'Loading the products…'} disabled={!products} autoComplete="off" className="field" /></label>
          {words.length > 0 && <ul className="mt-2 divide-y divide-border rounded-xl border border-border">{found.map((product) => <li key={product.id}><button type="button" onClick={() => { setLines((current) => [...current, { product, quantity: 1 }]); setSearch('') }} className="flex min-h-11 w-full items-center justify-between gap-4 px-3.5 py-2 text-left text-sm hover:bg-secondary"><span>{product.name}</span><span className="shrink-0 text-muted-foreground">{formatNPR(product.price || 0)}</span></button></li>)}{!found.length && <li className="px-3.5 py-3 text-sm text-muted-foreground">No product in stock with this name.</li>}</ul>}
          {lines.length > 0 && <ul className="mt-3 divide-y divide-border">{lines.map(({ product, quantity }) => <li key={product.id} className="flex items-center gap-3 py-2 text-sm"><span className="min-w-0 flex-1">{product.name}</span><span className="text-muted-foreground">{formatNPR((product.price || 0) * quantity)}</span><span className="flex items-center rounded-full border border-border"><button type="button" aria-label={`Fewer ${product.name}`} onClick={() => change(product.id, -1)} className="flex size-10 items-center justify-center rounded-full hover:bg-muted"><Minus className="size-4" /></button><span className="min-w-5 text-center">{quantity}</span><button type="button" aria-label={`More ${product.name}`} onClick={() => change(product.id, 1)} className="flex size-10 items-center justify-center rounded-full hover:bg-muted"><Plus className="size-4" /></button></span></li>)}<li className="flex justify-between py-2 font-semibold"><span>Total</span><span>{formatNPR(total)}</span></li></ul>}
        </div>
        <label className="label">Delivery charge<input type="number" min={0} max={100000} step={1} value={charge} onChange={(event) => setForm({ ...form, charge: event.target.value })} placeholder="Empty: tell the customer later" className="field" /></label>
        {!chat && <label className="label">Where did the customer ask?<select value={channel} onChange={(event) => setChannel(event.target.value as SocialChannel | 'website')} className="field">{SOCIAL_CHANNELS.map((item) => <option key={item} value={item}>{CHANNEL_NAMES[item]}</option>)}<option value="website">Phone call</option></select></label>}
        <label className="label sm:col-span-2">Note (optional)<input maxLength={500} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} className="field" /></label>
      </div>
      {error && <p role="alert" className="note-error mt-4">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-3"><button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save order'}</button><button type="button" onClick={onClose} className="btn btn-outline">Cancel</button></div>
    </form>
  )
}
