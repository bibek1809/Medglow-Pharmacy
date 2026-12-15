'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

type Item = { name: string; size: string; price: number; quantity: number }
type Order = {
  id: string; order_number: string; customer_name: string; customer_phone: string; location: string; landmark: string; note: string
  payment_method: string; items: Item[]; subtotal: number; status: string; alert_status: string
  alert_results: { to: string; ok: boolean; error?: string }[]; claimed_by_name: string | null; claimed_at: string | null; is_test: boolean; created_at: string
}

const STATUSES = ['received', 'accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled']
const LABELS: Record<string, string> = { received: 'Received', accepted: 'Accepted', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' }
const rs = (value: number) => `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Number(value))}`

export default function AdminOrders({ adminEmail }: { adminEmail: string }) {
  const [orders, setOrders] = useState<Order[]>([])
  const [staff, setStaff] = useState<{ phone: string; name: string }[]>([])
  const [filter, setFilter] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const response = await fetch(`/api/admin/orders${filter ? `?status=${filter}` : ''}`, { cache: 'no-store' })
    const data = await response.json().catch(() => ({}))
    if (response.ok) { setOrders(data.orders || []); setStaff(data.staff || []); setError('') } else setError(data.error || 'Could not load orders')
    setLoading(false)
  }, [filter])

  useEffect(() => { load() }, [load])
  useEffect(() => { const timer = setInterval(load, 30_000); return () => clearInterval(timer) }, [load])

  async function act(id: string, body: Record<string, string>) {
    const response = await fetch('/api/admin/orders', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...body }) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) setError(data.error || 'Action failed')
    await load()
  }

  function exportCsv() {
    const rows = [['Order', 'Date', 'Customer', 'Phone', 'Location', 'Items', 'Total', 'Status', 'Accepted by']]
    for (const order of orders) rows.push([order.order_number, new Date(order.created_at).toLocaleString('en-GB'), order.customer_name, `+${order.customer_phone}`, order.location, order.items.map((item) => `${item.name} x${item.quantity}`).join('; '), String(order.subtotal), LABELS[order.status], order.claimed_by_name || ''])
    const csv = rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }))
    link.download = `medglow-orders-${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
  }

  const todayCount = orders.filter((order) => !order.is_test && new Date(order.created_at).toDateString() === new Date().toDateString()).length
  const pending = orders.filter((order) => order.status === 'received').length

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Website orders</h1><p className="text-sm text-muted-foreground">Signed in as {adminEmail} · Today: {todayCount} · Waiting for accept: {pending}</p></div>
        <div className="flex flex-wrap gap-2 text-sm">
          <select value={filter} onChange={(event) => setFilter(event.target.value)} className="rounded-lg border border-border bg-card px-3 py-2"><option value="">All statuses</option>{STATUSES.map((status) => <option key={status} value={status}>{LABELS[status]}</option>)}</select>
          <button type="button" onClick={load} className="rounded-lg border border-border px-3 py-2">Refresh</button>
          <button type="button" onClick={exportCsv} className="rounded-lg border border-border px-3 py-2">Export CSV</button>
          <Link href="/admin/whatsapp" className="rounded-lg border border-border px-3 py-2">WhatsApp setup</Link>
          <Link href="/#admin" className="rounded-lg border border-border px-3 py-2">Main admin</Link>
        </div>
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      {loading && !orders.length && <p className="mt-8 text-sm text-muted-foreground">Loading…</p>}
      {!loading && !orders.length && !error && <p className="mt-8 text-sm text-muted-foreground">No orders yet.</p>}
      <ul className="mt-6 space-y-4">
        {orders.map((order) => (
          <li key={order.id} className={`rounded-2xl border bg-card p-5 ${order.status === 'received' ? 'border-amber-400' : 'border-border'}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{order.order_number} {order.is_test && <span className="ml-1 rounded bg-muted px-1.5 py-0.5 text-xs">TEST</span>}</p>
                <p className="text-xs text-muted-foreground">{new Date(order.created_at).toLocaleString('en-GB')} · {order.payment_method.toUpperCase()}</p>
              </div>
              <select aria-label={`Status of ${order.order_number}`} value={order.status} onChange={(event) => act(order.id, { action: 'status', status: event.target.value })} className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm">{STATUSES.map((status) => <option key={status} value={status}>{LABELS[status]}</option>)}</select>
            </div>
            <div className="mt-3 grid gap-4 text-sm md:grid-cols-3">
              <div><p className="font-medium">{order.customer_name}</p><a className="text-primary underline" href={`https://wa.me/${order.customer_phone}`} target="_blank" rel="noopener noreferrer">+{order.customer_phone}</a><p className="mt-1 text-muted-foreground">{order.location}{order.landmark ? ` (${order.landmark})` : ''}</p>{order.note && <p className="mt-1 italic">“{order.note}”</p>}</div>
              <ul className="space-y-0.5">{order.items.map((item, index) => <li key={index}>{item.name} × {item.quantity} <span className="text-muted-foreground">= {rs(item.price * item.quantity)}</span></li>)}<li className="pt-1 font-semibold">Total {rs(order.subtotal)}</li></ul>
              <div className="space-y-2">
                <p>WhatsApp alert: <strong>{order.alert_status}</strong></p>
                {order.alert_results?.filter((result) => !result.ok).map((result) => <p key={result.to} className="text-xs text-red-700">+{result.to}: {result.error}</p>)}
                {order.claimed_by_name ? <p>Accepted by <strong>{order.claimed_by_name}</strong>{order.claimed_at ? ` at ${new Date(order.claimed_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}</p> : <p className="text-amber-700">Not accepted yet</p>}
                <div className="flex flex-wrap gap-2">
                  {!order.claimed_by_name && <button type="button" onClick={() => act(order.id, { action: 'resend' })} className="rounded-lg border border-border px-2.5 py-1 text-xs">Resend alert</button>}
                  {order.claimed_by_name && <button type="button" onClick={() => act(order.id, { action: 'release' })} className="rounded-lg border border-border px-2.5 py-1 text-xs">Release</button>}
                  {staff.length > 0 && <select aria-label="Assign to" defaultValue="" onChange={(event) => { if (event.target.value) act(order.id, { action: 'assign', phone: event.target.value }) }} className="rounded-lg border border-border bg-background px-2 py-1 text-xs"><option value="">Assign to…</option>{staff.map((person) => <option key={person.phone} value={person.phone}>{person.name}</option>)}</select>}
                  <button type="button" onClick={() => window.print()} className="rounded-lg border border-border px-2.5 py-1 text-xs">Print</button>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </main>
  )
}
