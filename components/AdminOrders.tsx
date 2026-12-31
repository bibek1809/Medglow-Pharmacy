'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Globe, MapPin, MessagesSquare, Phone, Plus, RefreshCw, Trash2, Undo2, UserRound } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import OrderSteps, { CourierEntry } from '@/components/OrderSteps'
import { ORDER_STEPS, STEP_NAMES, WHO_KEY } from '@/lib/order-steps'
import OrderForm from '@/components/AdminOrderForm'
import { AdminEmpty, AdminHeading, useCanEdit } from '@/components/AdminShell'
import { adminFetch, csvCell, downloadCsv, errorText, whatsAppLink } from '@/lib/admin-client'
import { NOT_IN_LIST, placeName, PLACES_URL, splitLocation, type Place } from '@/lib/delivery-places'
import type { DeliverySettings } from '@/lib/delivery-store'
import Link from '@/components/AppLink'
import ChannelTag from '@/components/ChannelIcon'
import { CHANNEL_NAMES } from '@/lib/chat-types'
import { orderChannel, orderChat, orderSocial, type OrderChat } from '@/lib/order-channel'
import { formatNPR } from '@/lib/product-types'

type Item = { name: string; size: string; price: number; quantity: number }
type Order = {
  id: string; order_number: string; customer_name: string; customer_phone: string; location: string; landmark: string; note: string
  payment_method: string; items: Item[]; subtotal: number; delivery_charge?: number | null; status: string; alert_status: string
  alert_results: { to: string; ok: boolean; error?: string }[]; claimed_by_name: string | null; claimed_at: string | null; is_test: boolean; created_at: string
  status_history?: { status: string; at: string; by?: string; name?: string; chat?: OrderChat }[]
  courier_id?: string | null; courier_status?: string
  deleted_at?: string | null; deleted_by?: string | null
}

const STATUSES = [...ORDER_STEPS, 'cancelled']
const LABELS = STEP_NAMES
// The button that moves an order one step forward. Nepal Can Move has its own form.
const NEXT: Record<string, { status: string; label: string }> = {
  received: { status: 'accepted', label: 'Accept order' },
  accepted: { status: 'medipro', label: 'Entered in Medipro' },
  medipro: { status: 'courier', label: 'Enter in Nepal Can Move' },
  courier: { status: 'packed', label: 'Mark as packed' },
  packed: { status: 'out_for_delivery', label: 'Send out for delivery' },
  out_for_delivery: { status: 'delivered', label: 'Mark as delivered' },
}
const BADGE: Record<string, string> = { received: 'bg-amber-100 text-amber-900', delivered: 'bg-secondary text-secondary-foreground', cancelled: 'bg-red-50 text-red-800' }

export default function AdminOrders() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [staff, setStaff] = useState<{ phone: string; name: string }[]>([])
  const [filter, setFilter] = useState('')
  const [channel, setChannel] = useState<'social' | 'website' | ''>('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [askId, setAskId] = useState('') // the order that is about to be deleted forever
  const [message, setMessage] = useState('')
  const [adding, setAdding] = useState(false)
  const [courierId, setCourierId] = useState('') // the order whose Nepal Can Move form is open
  const [courier, setCourier] = useState(false) // the website may send orders to Nepal Can Move
  const [people, setPeople] = useState<{ id: string; name: string }[]>([])
  const [needsName, setNeedsName] = useState(false)
  const [who, setWho] = useState('')
  const [branches, setBranches] = useState<Place[]>([])
  const admin = useCanEdit(), nameField = useRef<HTMLSelectElement>(null)
  useEffect(() => setWho(sessionStorage.getItem(WHO_KEY) || ''), [])
  const [places, setPlaces] = useState<Record<string, Place>>({})
  const latest = useRef(0)
  // The areas of each delivery place, so that the team sees if the address belongs to it. Without them the orders still work.
  useEffect(() => {
    Promise.all([adminFetch<Place[]>(PLACES_URL), adminFetch<DeliverySettings>('/api/admin/delivery')])
      .then(([list, { own }]) => { setBranches(list); setPlaces(Object.fromEntries([...list, ...own].map((place) => [placeName(place), place]))) }).catch(() => { /* only the areas are missing */ })
  }, [])

  const load = useCallback(async () => {
    const turn = ++latest.current // a slow answer for another list must not replace the one on screen
    try {
      const data = await adminFetch<{ orders: Order[]; staff: { phone: string; name: string }[]; courier?: boolean; people?: { id: string; name: string }[]; needsName?: boolean }>(`/api/admin/orders${filter ? `?status=${filter}` : ''}`)
      if (turn === latest.current) { setOrders(data.orders || []); setStaff(data.staff || []); setCourier(!!data.courier); if (data.people) { setPeople(data.people); setNeedsName(!!data.needsName) } setError('') }
    } catch (problem) {
      if (turn === latest.current) { setError(errorText(problem)); setOrders((value) => value || []) }
    }
  }, [filter])
  useEffect(() => {
    load()
    const timer = window.setInterval(load, 30_000)
    return () => window.clearInterval(timer)
  }, [load])

  function show(status: string) {
    setFilter(status); setAskId(''); setCourierId(''); setMessage('')
    if (status !== filter) setOrders(null)
  }

  const person = people.some((item) => item.id === who) ? who : ''
  async function act(id: string, body: Record<string, unknown>, done = '', method = 'PATCH') {
    setMessage('')
    if (needsName && !person && ['status', 'courier', 'courier-number'].includes(String(body.action))) {
      setError('Choose your name first, so that everybody sees who did this step.')
      nameField.current?.scrollIntoView({ block: 'center' }); nameField.current?.focus()
      return
    }
    setBusyId(id)
    let problem = ''
    try { await adminFetch('/api/admin/orders', { method, body: { id, who: person, ...body } }); setMessage(done); setAskId(''); if (String(body.action).startsWith('courier') && body.action !== 'courier-again') setCourierId('') } catch (failure) { problem = errorText(failure) }
    await load()
    if (problem) setError(problem)
    setBusyId('')
  }

  const exportCsv = () => downloadCsv(`medglow-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Order', 'Date', 'Customer', 'Phone', 'Delivery place', 'Address', 'Items', 'Products total', 'Delivery', 'Status', 'From', 'Platform', 'Accepted by', 'Nepal Can Move number'],
    ...shown.map((order) => [order.order_number, new Date(order.created_at).toLocaleString('en-GB'), order.customer_name, `+${order.customer_phone}`, splitLocation(order.location).place, splitLocation(order.location).address, order.items.map((item) => `${item.name} x${item.quantity}`).join('; '), order.subtotal, order.delivery_charge ?? '', LABELS[order.status], orderSocial(order.status_history) ? 'Social media' : 'Website', orderSocial(order.status_history) ? CHANNEL_NAMES[orderSocial(order.status_history)!] : '', order.claimed_by_name || '', order.courier_id || '']),
  ].map((row) => row.map(csvCell).join(',')))

  /** All delivered orders, also the ones that were erased, without the customer. */
  async function downloadSales() {
    setBusyId('sales')
    try {
      const { sales } = await adminFetch<{ sales: { order_number: string; ordered_at: string; delivered_at: string; items: Item[]; total: number; delivery_charge?: number | null }[] }>('/api/admin/orders?status=sales')
      if (!sales.length) setMessage('There are no delivered orders yet.')
      else downloadCsv(`medglow-sales-${new Date().toISOString().slice(0, 10)}.csv`, [
        ['Order', 'Ordered', 'Delivered', 'Items', 'Products total', 'Delivery'],
        ...sales.map((sale) => [sale.order_number, new Date(sale.ordered_at).toLocaleDateString('en-GB'), new Date(sale.delivered_at).toLocaleDateString('en-GB'), sale.items.map((item) => `${item.name} x${item.quantity} at ${item.price}`).join('; '), Number(sale.total), sale.delivery_charge ?? '']),
      ].map((row) => row.map(csvCell).join(',')))
      setError('')
    } catch (problem) { setError(errorText(problem)) }
    setBusyId('')
  }
  const byCustomer = (order: Order) => order.status === 'cancelled' && order.status_history?.findLast((entry) => entry.status === 'cancelled')?.by === 'customer'
  const kindOf = (order: Order) => (orderSocial(order.status_history) ? 'social' : 'website')
  const shown = (orders || []).filter((order) => !channel || kindOf(order) === channel)
  const count = (tag: string) => (orders ? ` (${orders.filter((order) => kindOf(order) === tag).length})` : '')

  return (
    <>
      <AdminHeading title="Orders" text={filter === 'deleted' ? 'Orders stay here for 7 days. Then they are deleted forever by themselves. Bring back an order that you want to keep.' : 'This list updates by itself every 30 seconds. Delivered orders move to Deleted after 2 days. The sales record keeps them without the customer’s name.'}>
        <button data-edit type="button" aria-expanded={adding} onClick={() => { setAdding(!adding); setMessage('') }} className="btn btn-primary btn-small"><Plus className="size-4" aria-hidden="true" />Add an order</button>
        <button type="button" onClick={load} className="btn btn-outline btn-small"><RefreshCw className="size-4" aria-hidden="true" />Refresh</button>
        <button data-edit type="button" onClick={exportCsv} disabled={!shown.length} className="btn btn-outline btn-small"><Download className="size-4" aria-hidden="true" />Download</button>
        <button data-edit type="button" onClick={downloadSales} disabled={busyId === 'sales'} className="btn btn-outline btn-small"><Download className="size-4" aria-hidden="true" />Sales record</button>
      </AdminHeading>
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      <p role="status" className={message ? 'mb-4 rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground' : 'sr-only'}>{message}</p>
      {admin && people.length > 0 && filter !== 'deleted' && <label className={`label mb-4 max-w-sm print:hidden ${needsName && !person ? 'rounded-xl border border-amber-300 bg-amber-50 p-3.5' : ''}`}>Who is working on the orders now?
        <select ref={nameField} value={person} onChange={(event) => { setWho(event.target.value); sessionStorage.setItem(WHO_KEY, event.target.value); setError('') }} className="field"><option value="">{needsName ? 'Choose your name' : 'Admin'}</option>{people.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {adding && <OrderForm onClose={() => setAdding(false)} onSaved={(done) => { setAdding(false); show(''); setMessage(done); load() }} />}
      <div role="group" aria-label="Where the order comes from" className="mb-3 flex flex-wrap gap-2 print:hidden">{([['', 'All orders'], ['social', 'Social media'], ['website', 'Website']] as const).map(([tag, label]) => <button key={label} type="button" aria-pressed={channel === tag} onClick={() => { setChannel(tag); setAskId('') }} className="chip">{tag === 'social' ? <MessagesSquare className="size-4" aria-hidden="true" /> : tag === 'website' ? <Globe className="size-4" aria-hidden="true" /> : null}{label}{tag && count(tag)}</button>)}</div>
      <div className="mb-5 flex flex-wrap gap-2 print:hidden"><button type="button" aria-pressed={!filter} onClick={() => show('')} className="chip">All</button>{STATUSES.map((status) => <button key={status} type="button" aria-pressed={filter === status} onClick={() => show(status)} className="chip">{LABELS[status]}</button>)}<button type="button" aria-pressed={filter === 'deleted'} onClick={() => show('deleted')} className="chip"><Trash2 className="size-4" aria-hidden="true" />Deleted</button></div>
      {!orders ? <p className="text-muted-foreground">Loading…</p> : !orders.length && !error ? <AdminEmpty>{filter === 'deleted' ? 'No deleted orders.' : filter ? 'No orders with this status.' : 'No orders yet. They show up here as soon as a customer places one.'}</AdminEmpty> : null}
      {!!orders?.length && !shown.length && <AdminEmpty>{channel === 'social' ? 'No social media orders in this list.' : 'No website orders in this list.'}</AdminEmpty>}
      <ul className="space-y-4">
        {shown.map((order) => {
          const next = NEXT[order.status]
          const failed = order.alert_results?.filter((result) => !result.ok) || []
          const busy = busyId === order.id
          const tag = orderChannel(order.status_history), chat = orderChat(order.status_history), social = orderSocial(order.status_history), createdBy = order.status_history?.[0]?.by
          const { address, place } = splitLocation(order.location), areas = places[place]?.[4]
          const open = !order.deleted_at && !['cancelled', 'delivered'].includes(order.status)
          return (
            <li key={order.id} className={`panel ${order.status === 'received' ? '!border-accent' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-lg font-semibold">{order.customer_name}</h2><p className="text-sm text-muted-foreground">{order.order_number} · {new Date(order.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{order.is_test ? ' · Test' : ''}</p></div>
                <div className="flex flex-wrap items-center gap-2">{social ? <><span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1 text-sm font-medium text-violet-900"><MessagesSquare className="size-4" aria-hidden="true" />Social media</span><ChannelTag channel={social} /></> : <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-sm font-medium text-sky-900"><Globe className="size-4" aria-hidden="true" />Website</span>}<span className={`rounded-full px-3 py-1 text-sm font-medium ${BADGE[order.status] || 'bg-muted text-foreground'}`}>{byCustomer(order) ? 'Cancelled by the customer' : LABELS[order.status] || order.status}</span>{order.claimed_by_name && <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-medium text-primary-foreground"><UserRound className="size-4" aria-hidden="true" /><span className="sr-only">Accepted by </span>{order.claimed_by_name}</span>}</div>
              </div>
              <div className="mt-4 grid gap-5 text-sm sm:grid-cols-[1.3fr_1fr]">
                <div><ul className="space-y-1.5">{order.items.map((item, index) => <li key={index} className="flex justify-between gap-4"><span>{item.quantity} × {item.name}</span><span className="shrink-0 text-muted-foreground">{formatNPR(item.price * item.quantity)}</span></li>)}<li className="flex justify-between gap-4"><span>Delivery</span><span className="shrink-0 text-muted-foreground">{order.delivery_charge === null || order.delivery_charge === undefined ? 'Tell the customer' : Number(order.delivery_charge) ? formatNPR(Number(order.delivery_charge)) : 'Free'}</span></li><li className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold"><span>Total</span><span>{formatNPR(Number(order.subtotal) + Number(order.delivery_charge ?? 0))}</span></li></ul><OrderSteps status={order.status} history={order.status_history} /></div>
                <div className="space-y-2">
                  {place && <div className={`rounded-xl border px-3.5 py-3 ${place === NOT_IN_LIST ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-primary bg-secondary text-secondary-foreground'}`}>
                    <p className="text-xs font-medium">Delivery place</p>
                    <p className="mt-0.5 flex items-start gap-2 text-base font-semibold"><MapPin className="mt-0.5 size-5 shrink-0" aria-hidden="true" />{place === NOT_IN_LIST ? 'Not in the list. Ask the customer.' : place}</p>
                    {areas && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">Covers {areas}</p>}
                  </div>}
                  <div><p className="text-xs text-muted-foreground">Address from the customer</p><p className="font-medium">{address}</p>{order.landmark && <p className="text-muted-foreground">Near {order.landmark}</p>}</div><p className="text-muted-foreground">+{order.customer_phone}</p>{order.note && <p className="rounded-lg bg-muted p-2.5">{order.note}</p>}</div>
              </div>
              {order.courier_id && /^\d+$/.test(order.courier_id) && <p className="mt-3 text-sm">Nepal Can Move number <strong>{order.courier_id}</strong>{order.courier_status ? `: ${order.courier_status}` : ''}{open && courierId !== order.id && <button type="button" onClick={() => setCourierId(order.id)} className="ml-3 min-h-11 text-primary underline underline-offset-4 print:hidden">Change number</button>}{order.status === 'cancelled' && <span className="mt-1 block text-red-800">Please cancel it at Nepal Can Move too.</span>}</p>}
              {chat && <p className="mt-4 text-sm text-muted-foreground">Taken from {CHANNEL_NAMES[chat.channel]}{createdBy ? ` by ${order.status_history?.[0]?.name || createdBy}` : ''}. {chat.id ? <Link href={`/admin/social?chat=${chat.id}`} className="text-primary underline underline-offset-4 print:hidden">Open the chat</Link> : `Answer the customer on ${CHANNEL_NAMES[chat.channel]}.`}</p>}
              {open && !chat && <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground print:hidden">{tag === 'whatsapp' ? 'Answer this customer on WhatsApp.' : 'Call this customer.'}<button type="button" disabled={busy} onClick={() => act(order.id, { action: 'channel', channel: tag === 'whatsapp' ? 'website' : 'whatsapp', from: order.status }, `Order ${order.order_number} has the tag ${tag === 'whatsapp' ? 'Website' : 'WhatsApp'} now.`)} className="min-h-11 text-primary underline underline-offset-4">{tag === 'whatsapp' ? 'No message came? Change to Website' : 'They wrote on WhatsApp? Change to WhatsApp'}</button></p>}
              {order.deleted_at && <p className="mt-4 text-sm text-muted-foreground">Moved to Deleted on {new Date(order.deleted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{order.deleted_by === 'automatic' ? ', 2 days after delivery' : order.deleted_by ? ` by ${order.deleted_by}` : ''}. It will be deleted forever on {new Date(Date.parse(order.deleted_at) + 7 * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.</p>}
              {open && (courierId === order.id || order.courier_id === 'check') && branches.length > 0 && <CourierEntry order={order} places={branches} ready={courier} busy={busy} onAct={(body, done) => act(order.id, { ...body, from: order.status }, done)} onClose={() => setCourierId('')} />}
              {askId === order.id && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                <p className="font-medium">Delete order {order.order_number} of {order.customer_name} forever? You cannot get it back.</p>
                <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => act(order.id, {}, `Order ${order.order_number} was deleted forever.`, 'DELETE')} className="btn btn-small bg-red-700 text-white hover:bg-red-800">Yes, delete forever</button><button type="button" disabled={busy} onClick={() => setAskId('')} className="btn btn-outline btn-small">Keep it</button></div>
              </div>}
              <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
                {next && !order.deleted_at && <button type="button" disabled={busy} onClick={() => (next.status === 'courier' && !/^\d+$/.test(order.courier_id || '') ? setCourierId(order.id) : act(order.id, { action: 'status', status: next.status, from: order.status }))} className="btn btn-primary btn-small">{next.label}</button>}
                {(!chat || (!chat.id && chat.channel === 'whatsapp')) && <a href={whatsAppLink(order.customer_phone)} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small"><WhatsAppIcon className="size-4" />Chat</a>}
                <a href={`tel:+${order.customer_phone}`} className="btn btn-outline btn-small"><Phone className="size-4" aria-hidden="true" />Call</a>
                {order.deleted_at
                  ? <><button data-edit type="button" disabled={busy} onClick={() => act(order.id, { action: 'restore' }, `Order ${order.order_number} is back in Orders.`)} className="btn btn-outline btn-small"><Undo2 className="size-4" aria-hidden="true" />Bring back</button>{askId !== order.id && <button data-edit type="button" disabled={busy} onClick={() => setAskId(order.id)} className="btn btn-outline btn-small text-red-800"><Trash2 className="size-4" aria-hidden="true" />Delete forever</button>}</>
                  : <button data-edit type="button" disabled={busy} onClick={() => act(order.id, { action: 'delete' }, `Order ${order.order_number} was moved to Deleted. You can bring it back from there.`)} className="btn btn-outline btn-small text-red-800"><Trash2 className="size-4" aria-hidden="true" />Delete</button>}
              </div>
              {!order.deleted_at && (admin || open) && <details className="mt-4 border-t border-border pt-3 text-sm print:hidden">
                <summary className="text-muted-foreground">More options</summary>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select aria-label={`Status of ${order.order_number}`} disabled={busy} value={order.status} onChange={(event) => act(order.id, { action: 'status', status: event.target.value, from: order.status })} className="field mt-0 w-auto py-1.5">{STATUSES.filter((status) => admin || status !== 'cancelled').map((status) => <option key={status} value={status}>{LABELS[status]}</option>)}</select>
                  {admin && staff.length > 0 && <select aria-label="Give this order to" disabled={busy} value="" onChange={(event) => { if (event.target.value) act(order.id, { action: 'assign', phone: event.target.value }) }} className="field mt-0 w-auto py-1.5"><option value="">Give to…</option>{staff.map((person) => <option key={person.phone} value={person.phone}>{person.name}</option>)}</select>}
                  {admin && open && <button type="button" disabled={busy} onClick={() => act(order.id, { action: 'status', status: 'cancelled', from: order.status }, `Order ${order.order_number} is cancelled.`)} className="btn btn-outline btn-small text-red-800">Cancel this order</button>}
                  {admin && (order.claimed_by_name ? <button type="button" disabled={busy} onClick={() => act(order.id, { action: 'release' })} className="btn btn-outline btn-small">Let someone else take it</button> : <button type="button" disabled={busy} onClick={() => act(order.id, { action: 'resend' })} className="btn btn-outline btn-small">Send staff alert again</button>)}
                  <button type="button" onClick={() => window.print()} className="btn btn-outline btn-small">Print list</button>
                </div>
                {failed.map((result) => <p key={result.to} className="mt-2 text-xs text-red-800">Alert to +{result.to} failed: {result.error}</p>)}
              </details>}
            </li>
          )
        })}
      </ul>
    </>
  )
}
