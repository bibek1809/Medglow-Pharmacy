'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Download, Globe, MapPin, MessageCircle, Phone, Plus, RefreshCw, Search, Store, Trash2, Undo2, UserRound } from 'lucide-react'
import { InstagramIcon, TikTokIcon, WhatsAppIcon } from '@/components/BrandIcons'
import OrderPayment, { PaymentTag } from '@/components/OrderPayment'
import OrderSteps, { CourierEntry, OrderTicks } from '@/components/OrderSteps'
import { moneyOf, ORDER_STEPS, PAY_METHODS, STEP_NAMES, courierLink, stepOf, tickOf, WHO_KEY, type Payment } from '@/lib/order-steps'
import OrderRing from '@/components/OrderRing'
import OrderForm from '@/components/AdminOrderForm'
import { AdminEmpty, AdminHeading, useCanEdit } from '@/components/AdminShell'
import { adminFetch, csvCell, downloadCsv, errorText, whatsAppLink } from '@/lib/admin-client'
import { NOT_IN_LIST, placeName, PLACES_URL, splitLocation, type Place } from '@/lib/delivery-places'
import type { DeliverySettings } from '@/lib/delivery-store'
import { ORDER_SOURCES, orderChannel, orderTag, type OrderSource } from '@/lib/order-channel'
import { formatNPR } from '@/lib/product-types'

type Item = { name: string; size: string; price: number; quantity: number }
type Order = {
  id: string; order_number: string; customer_name: string; customer_phone: string; location: string; landmark: string; note: string
  payment_method: string; items: Item[]; subtotal: number; delivery_charge?: number | null; status: string; alert_status: string
  alert_results: { to: string; ok: boolean; error?: string }[]; claimed_by_name: string | null; claimed_at: string | null; is_test: boolean; created_at: string
  status_history?: { status: string; at: string; by?: string; name?: string }[]
  courier_id?: string | null; courier_status?: string; payments?: Payment[]; source?: string
  deleted_at?: string | null; deleted_by?: string | null
}

const STATUSES = [...ORDER_STEPS, 'cancelled']
const LABELS = STEP_NAMES
// The button that moves an order one step forward. Medipro and Nepal Can Move are ticks beside the steps.
const NEXT: Record<string, { status: string; label: string }> = {
  received: { status: 'accepted', label: 'Accept order' },
  accepted: { status: 'packed', label: 'Mark as packed' },
  packed: { status: 'out_for_delivery', label: 'Send out for delivery' },
  out_for_delivery: { status: 'delivered', label: 'Mark as delivered' },
}
/** Finds what is still to do, in the list that is on screen. */
const TODO = {
  '': { name: 'Everything', fits: () => true },
  medipro: { name: 'Not in Medipro yet', fits: (order: Order) => !tickOf(order.status_history, 'medipro') },
  courier: { name: 'Not in Nepal Can Move yet', fits: (order: Order) => !tickOf(order.status_history, 'courier') },
  due: { name: 'Payment due', fits: (order: Order) => moneyOf(order).due > 0 },
  paid: { name: 'Paid', fits: (order: Order) => moneyOf(order).due === 0 },
}
const TAG: Record<OrderSource, { colour: string; icon: ReactNode }> = {
  whatsapp: { colour: 'bg-emerald-100 text-emerald-900', icon: <WhatsAppIcon className="size-4" /> },
  website: { colour: 'bg-sky-100 text-sky-900', icon: <Globe className="size-4" aria-hidden="true" /> },
  facebook: { colour: 'bg-blue-100 text-blue-900', icon: <MessageCircle className="size-4" aria-hidden="true" /> },
  instagram: { colour: 'bg-pink-100 text-pink-900', icon: <InstagramIcon className="size-4" /> },
  tiktok: { colour: 'bg-neutral-200 text-neutral-900', icon: <TikTokIcon className="size-4" /> },
  phone: { colour: 'bg-violet-100 text-violet-900', icon: <Phone className="size-4" aria-hidden="true" /> },
  shop: { colour: 'bg-orange-100 text-orange-900', icon: <Store className="size-4" aria-hidden="true" /> },
}
const BADGE: Record<string, string> = { received: 'bg-amber-100 text-amber-900', delivered: 'bg-secondary text-secondary-foreground', cancelled: 'bg-red-50 text-red-800' }

export default function AdminOrders() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [staff, setStaff] = useState<{ phone: string; name: string }[]>([])
  const [filter, setFilter] = useState('')
  const [channel, setChannel] = useState<OrderSource | ''>('')
  const [todo, setTodo] = useState<keyof typeof TODO>('')
  const [typed, setTyped] = useState('')
  const [search, setSearch] = useState('')
  useEffect(() => { const timer = window.setTimeout(() => setSearch(typed.trim().length > 1 ? typed.trim() : ''), 350); return () => window.clearTimeout(timer) }, [typed])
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
  const [waiting, setWaiting] = useState<string[]>([]) // not accepted yet, whatever list is on screen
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
      const data = await adminFetch<{ orders: Order[]; waiting?: string[]; staff: { phone: string; name: string }[]; courier?: boolean; people?: { id: string; name: string }[]; needsName?: boolean }>(`/api/admin/orders${search ? `?q=${encodeURIComponent(search)}` : filter ? `?status=${filter}` : ''}`)
      if (turn === latest.current) { setOrders(data.orders || []); if (data.waiting) setWaiting(data.waiting); setStaff(data.staff || []); setCourier(!!data.courier); if (data.people) { setPeople(data.people); setNeedsName(!!data.needsName) } setError('') }
    } catch (problem) {
      if (turn === latest.current) { setError(errorText(problem)); setOrders((value) => value || []) }
    }
  }, [filter, search])
  useEffect(() => {
    load()
    const timer = window.setInterval(load, 30_000)
    return () => window.clearInterval(timer)
  }, [load])

  // A notification on the phone opens its order: show it, wherever it is in the list.
  const [wanted, setWanted] = useState('')
  useEffect(() => {
    const read = () => setWanted(new URLSearchParams(window.location.search).get('order') || '')
    read()
    window.addEventListener('medglow-open', read)
    return () => window.removeEventListener('medglow-open', read)
  }, [])
  const isThere = !!wanted && !!orders?.some((order) => order.order_number === wanted)
  useEffect(() => { if (isThere) document.getElementById(`order-${wanted}`)?.scrollIntoView({ block: 'start' }) }, [isThere, wanted])

  function show(status: string) {
    setFilter(status); setTyped(''); setSearch(''); setAskId(''); setCourierId(''); setMessage('')
    if (status !== filter || search) setOrders(null)
  }

  const person = people.some((item) => item.id === who) ? who : ''
  async function act(id: string, body: Record<string, unknown>, done = '', method = 'PATCH') {
    setMessage('')
    if (needsName && !person && ['status', 'tick', 'pay', 'courier', 'courier-number'].includes(String(body.action))) {
      setError('Choose your name first, so that everybody sees who did this step.')
      nameField.current?.scrollIntoView({ block: 'center' }); nameField.current?.focus()
      return false
    }
    setBusyId(id)
    let problem = ''
    try { await adminFetch('/api/admin/orders', { method, body: { id, who: person, ...body } }); setMessage(done); setAskId(''); if (String(body.action).startsWith('courier') && body.action !== 'courier-again') setCourierId('') } catch (failure) { problem = errorText(failure) }
    await load()
    if (problem) setError(problem)
    setBusyId('')
    return !problem
  }

  const exportCsv = () => downloadCsv(`medglow-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Order', 'Date', 'Customer', 'Phone', 'Delivery place', 'Address', 'Items', 'Products total', 'Delivery', 'Status', 'From', 'Accepted by', 'Nepal Can Move number', 'In Medipro', 'Paid', 'Still due', 'Paid with'],
    ...shown.map((order) => [order.order_number, new Date(order.created_at).toLocaleString('en-GB'), order.customer_name, `+${order.customer_phone}`, splitLocation(order.location).place, splitLocation(order.location).address, order.items.map((item) => `${item.name} x${item.quantity}`).join('; '), order.subtotal, order.delivery_charge ?? '', LABELS[order.status], ORDER_SOURCES[orderTag(order)], order.claimed_by_name || '', order.courier_id || '', tickOf(order.status_history, 'medipro') ? 'Yes' : 'No', moneyOf(order).paid, moneyOf(order).due, [...new Set((order.payments || []).map((payment) => PAY_METHODS[payment.method]))].join(', ')]),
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
  const shown = (orders || []).filter((order) => (!channel || orderTag(order) === channel) && TODO[todo].fits(order))
  const count = (tag: OrderSource) => (orders || []).filter((order) => orderTag(order) === tag).length

  return (
    <>
      <AdminHeading title="Orders" text={filter === 'deleted' ? 'Orders stay here for 7 days. Then they are deleted forever by themselves. Bring back an order that you want to keep.' : 'This list updates by itself every 30 seconds. Delivered and paid orders move to Deleted after 2 days, unpaid ones after 30 days. The sales record keeps them without the customer’s name.'}>
        <button type="button" aria-expanded={adding} onClick={() => { setAdding(!adding); setMessage('') }} className="btn btn-primary btn-small"><Plus className="size-4" aria-hidden="true" />Add an order</button>
        <button type="button" onClick={load} className="btn btn-outline btn-small"><RefreshCw className="size-4" aria-hidden="true" />Refresh</button>
        <button data-edit type="button" onClick={exportCsv} disabled={!shown.length} className="btn btn-outline btn-small"><Download className="size-4" aria-hidden="true" />Download</button>
        <button data-edit type="button" onClick={downloadSales} disabled={busyId === 'sales'} className="btn btn-outline btn-small"><Download className="size-4" aria-hidden="true" />Sales record</button>
      </AdminHeading>
      <OrderRing waiting={waiting} standard={admin} />
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      <p role="status" className={message ? 'mb-4 rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground' : 'sr-only'}>{message}</p>
      {admin && people.length > 0 && filter !== 'deleted' && <label className={`label mb-4 max-w-sm print:hidden ${needsName && !person ? 'rounded-xl border border-amber-300 bg-amber-50 p-3.5' : ''}`}>Who is working on the orders now?
        <select ref={nameField} value={person} onChange={(event) => { setWho(event.target.value); sessionStorage.setItem(WHO_KEY, event.target.value); setError('') }} className="field"><option value="">{needsName ? 'Choose your name' : 'Admin'}</option>{people.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {adding && needsName && !person && <p className="note-error mb-4">Choose your name above first, so that everybody sees who added the order.</p>}
      {adding && <OrderForm onClose={() => setAdding(false)} onSaved={(done) => { setAdding(false); show(''); setMessage(done); load() }} />}
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_15rem] print:hidden">
        <label className="label">Search<span className="relative block"><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" /><input type="search" value={typed} maxLength={60} onChange={(event) => setTyped(event.target.value)} placeholder="Order number, name, phone or NCM number" autoComplete="off" className="field !pl-10" /></span></label>
        <label className="label">Show<select value={todo} onChange={(event) => setTodo(event.target.value as keyof typeof TODO)} className="field">{Object.entries(TODO).map(([value, { name }]) => <option key={value} value={value}>{name}</option>)}</select></label>
      </div>
      {search && <p className="mb-3 text-sm text-muted-foreground">Results for “{search}” in all lists, also in Deleted. <button type="button" onClick={() => show(filter)} className="min-h-11 text-primary underline underline-offset-4">Show the list again</button></p>}
      <div role="group" aria-label="Where the order came from" className="mb-3 flex flex-wrap gap-2 print:hidden"><button type="button" aria-pressed={!channel} onClick={() => { setChannel(''); setAskId('') }} className="chip">All orders</button>{(Object.keys(ORDER_SOURCES) as OrderSource[]).filter((tag) => ['whatsapp', 'website', channel].includes(tag) || count(tag) > 0).map((tag) => <button key={tag} type="button" aria-pressed={channel === tag} onClick={() => { setChannel(tag); setAskId('') }} className="chip">{TAG[tag].icon}{ORDER_SOURCES[tag]}{orders && ` (${count(tag)})`}</button>)}</div>
      {!search && <div className="mb-5 flex flex-wrap gap-2 print:hidden"><button type="button" aria-pressed={!filter} onClick={() => show('')} className="chip">All</button>{STATUSES.map((status) => <button key={status} type="button" aria-pressed={filter === status} onClick={() => show(status)} className="chip">{LABELS[status]}</button>)}<button type="button" aria-pressed={filter === 'deleted'} onClick={() => show('deleted')} className="chip"><Trash2 className="size-4" aria-hidden="true" />Deleted</button></div>}
      {!orders ? <p className="text-muted-foreground">Loading…</p> : !orders.length && !error ? <AdminEmpty>{search ? 'Nothing found. Try the order number, the name or the phone number.' : filter === 'deleted' ? 'No deleted orders.' : filter ? 'No orders with this status.' : 'No orders yet. They show up here as soon as a customer places one.'}</AdminEmpty> : null}
      {!!orders?.length && !shown.length && <AdminEmpty>No order in this list fits. Choose “All orders” and “Everything” to see them all.</AdminEmpty>}
      <ul className="space-y-4">
        {shown.map((order) => {
          const next = NEXT[stepOf(order.status)]
          const failed = order.alert_results?.filter((result) => !result.ok) || []
          const busy = busyId === order.id
          const tag = orderTag(order), answer = orderChannel(order.status_history), fromWebsite = (order.source || 'website') === 'website'
          const { address, place } = splitLocation(order.location), areas = places[place]?.[4]
          const open = !order.deleted_at && !['cancelled', 'delivered'].includes(order.status)
          return (
            <li key={order.id} id={`order-${order.order_number}`} className={`panel scroll-mt-4 ${order.status === 'received' ? '!border-accent' : ''} ${wanted === order.order_number ? 'ring-2 ring-primary' : ''}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h2 className="text-lg font-semibold">{order.customer_name}</h2><p className="text-sm text-muted-foreground">{order.order_number} · {new Date(order.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{order.is_test ? ' · Test' : ''}</p></div>
                <div className="flex flex-wrap items-center gap-2"><span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${TAG[tag].colour}`}>{TAG[tag].icon}{ORDER_SOURCES[tag]}</span><span className={`rounded-full px-3 py-1 text-sm font-medium ${BADGE[order.status] || 'bg-muted text-foreground'}`}>{byCustomer(order) ? 'Cancelled by the customer' : LABELS[stepOf(order.status)] || order.status}</span>{!['received', 'cancelled'].includes(order.status) && <PaymentTag order={order} />}{order.deleted_at && search && <span className="rounded-full bg-red-50 px-3 py-1 text-sm font-medium text-red-800">In Deleted</span>}{order.claimed_by_name && <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-sm font-medium text-primary-foreground"><UserRound className="size-4" aria-hidden="true" /><span className="sr-only">Accepted by </span>{order.claimed_by_name}</span>}</div>
              </div>
              <div className="mt-4 grid gap-5 text-sm sm:grid-cols-[1.3fr_1fr]">
                <div><ul className="space-y-1.5">{order.items.map((item, index) => <li key={index} className="flex justify-between gap-4"><span>{item.quantity} × {item.name}</span><span className="shrink-0 text-muted-foreground">{formatNPR(item.price * item.quantity)}</span></li>)}<li className="flex justify-between gap-4"><span>Delivery</span><span className="shrink-0 text-muted-foreground">{order.delivery_charge === null || order.delivery_charge === undefined ? 'Tell the customer' : Number(order.delivery_charge) ? formatNPR(Number(order.delivery_charge)) : 'Free'}</span></li><li className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold"><span>Total</span><span>{formatNPR(Number(order.subtotal) + Number(order.delivery_charge ?? 0))}</span></li></ul><OrderSteps status={order.status} history={order.status_history} />{!['received', 'cancelled'].includes(order.status) && <OrderTicks history={order.status_history} courierId={order.courier_id} disabled={busy || !!order.deleted_at} onTick={(tick, on) => act(order.id, { action: 'tick', tick, on, from: order.status }, tick === 'courier' && on ? `Order ${order.order_number} is ticked. Write its Nepal Can Move number, so that everybody can open it.` : '').then((done) => { if (done && tick === 'courier') setCourierId(on ? order.id : '') })} />}{!['received', 'cancelled'].includes(order.status) && !order.deleted_at && <OrderPayment order={order} admin={admin} busy={busy} onAct={(body, done) => act(order.id, { ...body, from: order.status }, done)} />}</div>
                <div className="space-y-2">
                  {place && <div className={`rounded-xl border px-3.5 py-3 ${place === NOT_IN_LIST ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-primary bg-secondary text-secondary-foreground'}`}>
                    <p className="text-xs font-medium">Delivery place</p>
                    <p className="mt-0.5 flex items-start gap-2 text-base font-semibold"><MapPin className="mt-0.5 size-5 shrink-0" aria-hidden="true" />{place === NOT_IN_LIST ? 'Not in the list. Ask the customer.' : place}</p>
                    {areas && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">Covers {areas}</p>}
                  </div>}
                  <div><p className="text-xs text-muted-foreground">Address from the customer</p><p className="font-medium">{address}</p>{order.landmark && <p className="text-muted-foreground">Near {order.landmark}</p>}</div><p className="text-muted-foreground">+{order.customer_phone}</p>{order.note && <p className="rounded-lg bg-muted p-2.5">{order.note}</p>}</div>
              </div>
              {order.courier_id && /^\d+$/.test(order.courier_id) && <p className="mt-3 text-sm">Nepal Can Move number <a href={courierLink(order.courier_id)} target="_blank" rel="noopener noreferrer" className="font-bold text-primary underline underline-offset-4">{order.courier_id}</a>{order.courier_status ? `: ${order.courier_status}` : ''}{open && courierId !== order.id && <button type="button" onClick={() => setCourierId(order.id)} className="ml-3 min-h-11 text-primary underline underline-offset-4 print:hidden">Change number</button>}{order.status === 'cancelled' && <span className="mt-1 block text-red-800">Please cancel it at Nepal Can Move too.</span>}</p>}
              {open && <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground print:hidden">{fromWebsite ? answer === 'whatsapp' ? 'Answer this customer on WhatsApp.' : 'Call this customer.' : tag === 'phone' || tag === 'shop' ? 'Call this customer.' : `Answer this customer on ${ORDER_SOURCES[tag]}.`}{fromWebsite && <button type="button" disabled={busy} onClick={() => act(order.id, { action: 'channel', channel: answer === 'whatsapp' ? 'website' : 'whatsapp', from: order.status }, `Order ${order.order_number} has the tag ${answer === 'whatsapp' ? 'Website' : 'WhatsApp'} now.`)} className="min-h-11 text-primary underline underline-offset-4">{answer === 'whatsapp' ? 'No message came? Change to Website' : 'They wrote on WhatsApp? Change to WhatsApp'}</button>}</p>}
              {order.deleted_at && <p className="mt-4 text-sm text-muted-foreground">Moved to Deleted on {new Date(order.deleted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{order.deleted_by === 'automatic' ? ', 2 days after delivery' : order.deleted_by ? ` by ${order.deleted_by}` : ''}. It will be deleted forever on {new Date(Date.parse(order.deleted_at) + 7 * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.</p>}
              {open && (courierId === order.id || order.courier_id === 'check') && branches.length > 0 && <CourierEntry order={order} places={branches} ready={courier} busy={busy} onAct={(body, done) => act(order.id, { ...body, from: order.status }, done)} onClose={() => setCourierId('')} />}
              {askId === order.id && <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
                <p className="font-medium">Delete order {order.order_number} of {order.customer_name} forever? You cannot get it back.</p>
                <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => act(order.id, {}, `Order ${order.order_number} was deleted forever.`, 'DELETE')} className="btn btn-small bg-red-700 text-white hover:bg-red-800">Yes, delete forever</button><button type="button" disabled={busy} onClick={() => setAskId('')} className="btn btn-outline btn-small">Keep it</button></div>
              </div>}
              <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
                {next && !order.deleted_at && <button type="button" disabled={busy} onClick={() => act(order.id, { action: 'status', status: next.status, from: order.status })} className="btn btn-primary btn-small">{next.label}</button>}
                {open && order.status !== 'received' && !order.courier_id && courierId !== order.id && <button type="button" disabled={busy} onClick={() => setCourierId(order.id)} className="btn btn-outline btn-small">{courier ? 'Send to Nepal Can Move' : 'Nepal Can Move number'}</button>}
                <a href={whatsAppLink(order.customer_phone)} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small"><WhatsAppIcon className="size-4" />Chat</a>
                <a href={`tel:+${order.customer_phone}`} className="btn btn-outline btn-small"><Phone className="size-4" aria-hidden="true" />Call</a>
                {order.deleted_at
                  ? <><button data-edit type="button" disabled={busy} onClick={() => act(order.id, { action: 'restore' }, `Order ${order.order_number} is back in Orders.`)} className="btn btn-outline btn-small"><Undo2 className="size-4" aria-hidden="true" />Bring back</button>{askId !== order.id && <button data-edit type="button" disabled={busy} onClick={() => setAskId(order.id)} className="btn btn-outline btn-small text-red-800"><Trash2 className="size-4" aria-hidden="true" />Delete forever</button>}</>
                  : <button data-edit type="button" disabled={busy} onClick={() => act(order.id, { action: 'delete' }, `Order ${order.order_number} was moved to Deleted. You can bring it back from there.`)} className="btn btn-outline btn-small text-red-800"><Trash2 className="size-4" aria-hidden="true" />Delete</button>}
              </div>
              {!order.deleted_at && (admin || open) && <details className="mt-4 border-t border-border pt-3 text-sm print:hidden">
                <summary className="text-muted-foreground">More options</summary>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <select aria-label={`Status of ${order.order_number}`} disabled={busy} value={stepOf(order.status)} onChange={(event) => act(order.id, { action: 'status', status: event.target.value, from: order.status })} className="field mt-0 w-auto py-1.5">{STATUSES.filter((status) => admin || status !== 'cancelled').map((status) => <option key={status} value={status}>{LABELS[status]}</option>)}</select>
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
