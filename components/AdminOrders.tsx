'use client'

import { useCallback, useEffect, useState } from 'react'
import { Download, Phone, RefreshCw } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, csvCell, downloadCsv, errorText, whatsAppLink } from '@/lib/admin-client'
import { formatNPR } from '@/lib/product-types'

type Item = { name: string; size: string; price: number; quantity: number }
type Order = {
  id: string; order_number: string; customer_name: string; customer_phone: string; location: string; landmark: string; note: string
  payment_method: string; items: Item[]; subtotal: number; status: string; alert_status: string
  alert_results: { to: string; ok: boolean; error?: string }[]; claimed_by_name: string | null; claimed_at: string | null; is_test: boolean; created_at: string
}

const STATUSES = ['received', 'accepted', 'packed', 'out_for_delivery', 'delivered', 'cancelled']
const LABELS: Record<string, string> = { received: 'New', accepted: 'Accepted', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' }
// The button that moves an order one step forward.
const NEXT: Record<string, { status: string; label: string }> = {
  received: { status: 'accepted', label: 'Accept order' },
  accepted: { status: 'packed', label: 'Mark as packed' },
  packed: { status: 'out_for_delivery', label: 'Send out for delivery' },
  out_for_delivery: { status: 'delivered', label: 'Mark as delivered' },
}
const BADGE: Record<string, string> = { received: 'bg-amber-100 text-amber-900', delivered: 'bg-secondary text-secondary-foreground', cancelled: 'bg-red-50 text-red-800' }

export default function AdminOrders() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [staff, setStaff] = useState<{ phone: string; name: string }[]>([])
  const [filter, setFilter] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')

  const load = useCallback(() => adminFetch<{ orders: Order[]; staff: { phone: string; name: string }[] }>(`/api/admin/orders${filter ? `?status=${filter}` : ''}`).then((data) => { setOrders(data.orders || []); setStaff(data.staff || []); setError('') }).catch((problem) => { setError(errorText(problem)); setOrders((value) => value || []) }), [filter])
  useEffect(() => {
    load()
    const timer = window.setInterval(load, 30_000)
    return () => window.clearInterval(timer)
  }, [load])

  async function act(id: string, body: Record<string, string>) {
    setBusyId(id)
    let problem = ''
    try { await adminFetch('/api/admin/orders', { method: 'PATCH', body: { id, ...body } }) } catch (failure) { problem = errorText(failure) }
    await load()
    if (problem) setError(problem)
    setBusyId('')
  }

  const exportCsv = () => downloadCsv(`medglow-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Order', 'Date', 'Customer', 'Phone', 'Location', 'Items', 'Total', 'Status', 'Accepted by'],
    ...(orders || []).map((order) => [order.order_number, new Date(order.created_at).toLocaleString('en-GB'), order.customer_name, `+${order.customer_phone}`, order.location, order.items.map((item) => `${item.name} x${item.quantity}`).join('; '), order.subtotal, LABELS[order.status], order.claimed_by_name || '']),
  ].map((row) => row.map(csvCell).join(',')))

  return (
    <>
      <AdminHeading title="Orders" text="This list updates by itself every 30 seconds.">
        <button type="button" onClick={load} className="btn btn-outline btn-small"><RefreshCw className="size-4" aria-hidden="true" />Refresh</button>
        <button type="button" onClick={exportCsv} disabled={!orders?.length} className="btn btn-outline btn-small"><Download className="size-4" aria-hidden="true" />Download</button>
      </AdminHeading>
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      <div className="mb-5 flex flex-wrap gap-2 print:hidden"><button type="button" aria-pressed={!filter} onClick={() => setFilter('')} className="chip">All</button>{STATUSES.map((status) => <button key={status} type="button" aria-pressed={filter === status} onClick={() => setFilter(status)} className="chip">{LABELS[status]}</button>)}</div>
      {!orders ? <p className="text-muted-foreground">Loading…</p> : !orders.length && !error ? <AdminEmpty>{filter ? 'No orders with this status.' : 'No orders yet. They show up here as soon as a customer sends one.'}</AdminEmpty> : null}
      <ul className="space-y-4">
        {(orders || []).map((order) => {
          const next = NEXT[order.status]
          const failed = order.alert_results?.filter((result) => !result.ok) || []
          const busy = busyId === order.id
          return (
            <li key={order.id} className={`panel ${order.status === 'received' ? '!border-accent' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-lg font-semibold">{order.customer_name}</h2><p className="text-sm text-muted-foreground">{order.order_number} · {new Date(order.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{order.is_test ? ' · Test' : ''}</p></div>
                <span className={`rounded-full px-3 py-1 text-sm font-medium ${BADGE[order.status] || 'bg-muted text-foreground'}`}>{LABELS[order.status] || order.status}</span>
              </div>
              <div className="mt-4 grid gap-5 text-sm sm:grid-cols-[1.3fr_1fr]">
                <ul className="space-y-1.5">{order.items.map((item, index) => <li key={index} className="flex justify-between gap-4"><span>{item.quantity} × {item.name}</span><span className="shrink-0 text-muted-foreground">{formatNPR(item.price * item.quantity)}</span></li>)}<li className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold"><span>Total</span><span>{formatNPR(Number(order.subtotal))}</span></li></ul>
                <div className="space-y-1.5"><p className="font-medium">{order.location}</p>{order.landmark && <p className="text-muted-foreground">Near {order.landmark}</p>}<p className="text-muted-foreground">+{order.customer_phone}</p>{order.note && <p className="rounded-lg bg-muted p-2.5">{order.note}</p>}{order.claimed_by_name && <p className="text-muted-foreground">Accepted by {order.claimed_by_name}</p>}</div>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
                {next && <button type="button" disabled={busy} onClick={() => act(order.id, { action: 'status', status: next.status })} className="btn btn-primary btn-small">{next.label}</button>}
                <a href={whatsAppLink(order.customer_phone)} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small"><WhatsAppIcon className="size-4" />Chat</a>
                <a href={`tel:+${order.customer_phone}`} className="btn btn-outline btn-small"><Phone className="size-4" aria-hidden="true" />Call</a>
              </div>
              <details className="mt-4 border-t border-border pt-3 text-sm print:hidden">
                <summary className="text-muted-foreground">More options</summary>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select aria-label={`Status of ${order.order_number}`} disabled={busy} value={order.status} onChange={(event) => act(order.id, { action: 'status', status: event.target.value })} className="field mt-0 w-auto py-1.5">{STATUSES.map((status) => <option key={status} value={status}>{LABELS[status]}</option>)}</select>
                  {staff.length > 0 && <select aria-label="Give this order to" disabled={busy} value="" onChange={(event) => { if (event.target.value) act(order.id, { action: 'assign', phone: event.target.value }) }} className="field mt-0 w-auto py-1.5"><option value="">Give to…</option>{staff.map((person) => <option key={person.phone} value={person.phone}>{person.name}</option>)}</select>}
                  {order.claimed_by_name ? <button type="button" disabled={busy} onClick={() => act(order.id, { action: 'release' })} className="btn btn-outline btn-small">Let someone else take it</button> : <button type="button" disabled={busy} onClick={() => act(order.id, { action: 'resend' })} className="btn btn-outline btn-small">Send staff alert again</button>}
                  <button type="button" onClick={() => window.print()} className="btn btn-outline btn-small">Print list</button>
                </div>
                {failed.map((result) => <p key={result.to} className="mt-2 text-xs text-red-800">Alert to +{result.to} failed: {result.error}</p>)}
              </details>
            </li>
          )
        })}
      </ul>
    </>
  )
}
