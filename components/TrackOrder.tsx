'use client'

import { useState, type FormEvent } from 'react'
import { Check } from 'lucide-react'
import { formatNPR } from '@/lib/product-types'
import { siteConfig } from '@/lib/site-config'

const STEPS = ['received', 'accepted', 'packed', 'out_for_delivery', 'delivered']
const LABELS: Record<string, string> = { received: 'Order received', accepted: 'Accepted by our team', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered' }

type Tracked = { orderNumber: string; status: string; statusLabel: string; items: { name: string; quantity: number }[]; subtotal: number; createdAt: string }

export default function TrackOrder({ initialOrder }: { initialOrder: string }) {
  const [orderNumber, setOrderNumber] = useState(initialOrder)
  const [phone, setPhone] = useState('')
  const [result, setResult] = useState<Tracked | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setError(''); setResult(null)
    try {
      const response = await fetch('/api/orders/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderNumber, phone }) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Order not found.')
      setResult(data)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Order not found.')
    } finally {
      setBusy(false)
    }
  }

  const current = result ? STEPS.indexOf(result.status) : -1
  return (
    <>
      <form onSubmit={submit} className="panel mt-7 space-y-4">
        <label className="label">Order number<input required maxLength={30} value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} placeholder="MG-261216-AB12" className="field" /></label>
        <label className="label">Mobile number you ordered with<input required inputMode="numeric" autoComplete="tel" maxLength={20} value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="98XXXXXXXX" className="field" /></label>
        <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? 'Checking…' : 'Check my order'}</button>
      </form>
      {error && <p role="alert" className="note-error mt-4">{error}</p>}
      {result && (
        <section className="panel mt-6" aria-live="polite">
          <p className="text-sm text-muted-foreground">{result.orderNumber} · {new Date(result.createdAt).toLocaleDateString('en-GB')}</p>
          <h2 className="mt-1 text-xl font-semibold">{result.statusLabel}</h2>
          {result.status !== 'cancelled' && <ol className="mt-5 space-y-3">{STEPS.map((step, index) => <li key={step} aria-current={index === current ? 'step' : undefined} className={`flex items-center gap-3 ${index <= current ? 'font-medium' : 'text-muted-foreground'}`}><span className={`flex size-7 items-center justify-center rounded-full ${index <= current ? 'bg-primary text-primary-foreground' : 'border border-input'}`}>{index <= current && <Check className="size-4" aria-hidden="true" />}</span>{LABELS[step]}</li>)}</ol>}
          <ul className="mt-6 space-y-1 border-t border-border pt-4 text-sm">{result.items.map((item, index) => <li key={index}>{item.name} × {item.quantity}</li>)}</ul>
          <p className="mt-3">Total: <strong>{formatNPR(Number(result.subtotal))}</strong> + delivery</p>
        </section>
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">Lost your order number? <a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer" className="text-link">Ask us on WhatsApp</a></p>
    </>
  )
}
