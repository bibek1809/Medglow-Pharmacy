'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { formatNPR } from '@/lib/product-types'

const STEPS = ['received', 'accepted', 'packed', 'out_for_delivery', 'delivered']
const LABELS: Record<string, string> = { received: 'Received', accepted: 'Accepted', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' }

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
  const field = 'mt-1 w-full rounded-lg border border-border bg-card px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border"><div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-5"><Link href="/" className="font-semibold">MedGlow Pharmacy</Link><nav className="flex gap-5 text-sm"><Link href="/shop">Shop</Link></nav></div></header>
      <section className="mx-auto max-w-xl px-4 py-12">
        <h1 className="text-3xl font-semibold tracking-tight">Track your order</h1>
        <form onSubmit={submit} className="mt-6 space-y-3">
          <label className="block text-sm">Order number<input required value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} placeholder="MG-261216-AB12" className={field} /></label>
          <label className="block text-sm">Mobile number used for the order<input required inputMode="numeric" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="98XXXXXXXX" className={field} /></label>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60">{busy ? 'Checking…' : 'Check status'}</button>
        </form>
        {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {result && (
          <div className="mt-8 rounded-2xl border border-border bg-card p-5" aria-live="polite">
            <p className="text-sm text-muted-foreground">Order {result.orderNumber} · {new Date(result.createdAt).toLocaleDateString('en-GB')}</p>
            <p className="mt-1 text-xl font-semibold">{result.statusLabel}</p>
            {result.status !== 'cancelled' && (
              <ol className="mt-5 grid grid-cols-5 gap-1 text-center text-[11px]">
                {STEPS.map((step, index) => <li key={step} className="flex flex-col items-center gap-1"><span className={`h-1.5 w-full rounded-full ${index <= current ? 'bg-primary' : 'bg-muted'}`} /><span className={index <= current ? 'font-semibold' : 'text-muted-foreground'}>{LABELS[step]}</span></li>)}
              </ol>
            )}
            <ul className="mt-5 space-y-1 text-sm">{result.items.map((item, index) => <li key={index}>{item.name} × {item.quantity}</li>)}</ul>
            <p className="mt-3 text-sm">Total: <strong>{formatNPR(Number(result.subtotal))}</strong> + delivery</p>
          </div>
        )}
      </section>
    </main>
  )
}
