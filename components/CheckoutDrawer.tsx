'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Product } from '@/lib/product-types'
import { formatNPR } from '@/lib/product-types'

type Result = { orderNumber: string | null; subtotal: number; whatsappLink: string }

const DETAILS_KEY = 'medglow-checkout-details'

export default function CheckoutDrawer({
  items,
  quantities,
  onQuantity,
  onClose,
  onOrdered,
}: {
  items: Product[]
  quantities: Record<string, number>
  onQuantity: (id: string, quantity: number) => void
  onClose: () => void
  onOrdered: () => void
}) {
  const [details, setDetails] = useState({ name: '', phone: '', location: '', landmark: '', note: '' })
  const [website, setWebsite] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  const subtotal = items.reduce((total, item) => total + (item.price || 0) * (quantities[item.id] || 0), 0)

  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DETAILS_KEY) || 'null')
      if (saved && typeof saved === 'object') setDetails((value) => ({ ...value, ...saved, note: '' }))
    } catch {}
    panel.current?.focus()
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!/^9[78]\d{8}$/.test(details.phone.replace(/\D/g, '').replace(/^977/, ''))) { setError('Enter a valid mobile number, e.g. 98XXXXXXXX.'); return }
    setBusy(true)
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...details, website, items: items.map((item) => ({ id: item.id, quantity: quantities[item.id] })) }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not place the order.')
      localStorage.setItem(DETAILS_KEY, JSON.stringify({ name: details.name, phone: details.phone, location: details.location, landmark: details.landmark }))
      setResult(data)
      onOrdered()
      // Hand over to WhatsApp after a moment, so the emptied cart is saved first.
      window.setTimeout(() => window.location.assign(data.whatsappLink), 800)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not place the order.')
    } finally {
      setBusy(false)
    }
  }

  const field = 'mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="checkout-title" onClick={(event) => event.stopPropagation()} className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-card shadow-2xl outline-none">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 id="checkout-title" className="text-lg font-semibold">{result ? 'One last step' : 'Your order'}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg px-3 py-1.5 text-xl leading-none hover:bg-muted">×</button>
        </div>

        {result ? (
          <div className="space-y-4 p-5">
            <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">{result.orderNumber && <>Your order number is <strong>{result.orderNumber}</strong>. </>}We are opening WhatsApp with your order already typed. <strong>Press Send there</strong> so our team receives it. They will confirm stock, delivery charge and payment in the chat.</p>
            <p className="text-sm text-muted-foreground">Total: <strong className="text-foreground">{formatNPR(result.subtotal)}</strong> + delivery</p>
            <a href={result.whatsappLink} target="_blank" rel="noopener noreferrer" className="block rounded-xl bg-emerald-700 px-4 py-3 text-center font-semibold text-white hover:bg-emerald-800">Open WhatsApp and send the order</a>
            {result.orderNumber && <Link href={`/track?order=${encodeURIComponent(result.orderNumber)}`} className="block rounded-xl border border-border px-4 py-3 text-center text-sm font-semibold hover:bg-muted">Track this order</Link>}
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-1 flex-col">
            <ul className="divide-y divide-border px-5">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3">
                  {item.image ? <img src={item.image} alt="" className="size-12 rounded-lg object-cover" /> : <div className="size-12 rounded-lg bg-muted" />}
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-sm font-medium">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{formatNPR((item.price || 0) * (quantities[item.id] || 0))}</p>
                  </div>
                  <div className="flex items-center rounded-lg border border-border">
                    <button type="button" aria-label={`Fewer ${item.name}`} onClick={() => onQuantity(item.id, (quantities[item.id] || 0) - 1)} className="px-2.5 py-1.5">−</button>
                    <span className="min-w-6 text-center text-sm" aria-live="polite">{quantities[item.id]}</span>
                    <button type="button" aria-label={`More ${item.name}`} onClick={() => onQuantity(item.id, Math.min(20, (quantities[item.id] || 0) + 1))} className="px-2.5 py-1.5">+</button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mx-5 flex justify-between border-t border-border py-3 text-sm"><span>Subtotal</span><strong>{formatNPR(subtotal)}</strong></div>
            <p className="mx-5 -mt-1 text-xs text-muted-foreground">Delivery charge is confirmed by our team. Final price is confirmed before delivery.</p>

            <fieldset className="space-y-3 px-5 py-4">
              <legend className="mb-1 text-sm font-semibold">Delivery details</legend>
              <label className="block text-sm">Full name<input required minLength={2} maxLength={80} autoComplete="name" value={details.name} onChange={(event) => setDetails({ ...details, name: event.target.value })} className={field} /></label>
              <label className="block text-sm">Mobile number<input required inputMode="numeric" autoComplete="tel" placeholder="98XXXXXXXX" value={details.phone} onChange={(event) => setDetails({ ...details, phone: event.target.value })} className={field} /></label>
              <label className="block text-sm">Location (area, tole, municipality, ward)<input required minLength={3} maxLength={300} autoComplete="street-address" value={details.location} onChange={(event) => setDetails({ ...details, location: event.target.value })} className={field} /></label>
              <label className="block text-sm">Landmark (optional)<input maxLength={200} value={details.landmark} onChange={(event) => setDetails({ ...details, landmark: event.target.value })} className={field} /></label>
              <label className="block text-sm">Note (optional)<textarea maxLength={500} rows={2} value={details.note} onChange={(event) => setDetails({ ...details, note: event.target.value })} className={field} /></label>
              <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">No online payment is needed. Our team arranges payment with you on WhatsApp.</p>
              <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(event) => setWebsite(event.target.value)} className="hidden" name="website" />
            </fieldset>

            {error && <p role="alert" className="mx-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            <div className="mt-auto space-y-2 border-t border-border p-5">
              <button type="submit" disabled={busy || !items.length} className="w-full rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60">{busy ? 'Preparing order…' : `Order on WhatsApp · ${formatNPR(subtotal)}`}</button>
              <p className="text-center text-xs text-muted-foreground">Skin care and baby care only. Prescription medicines are not sold online.</p>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
