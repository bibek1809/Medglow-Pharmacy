'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import Link from '@/components/AppLink'
import { AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { nepalDay } from '@/lib/festivals'
import { formatNPR } from '@/lib/product-types'

type Day = { day: string; views: number | null; visitors: number | null; checkouts: number | null; chats: number | null; carts: number | null }
type Order = { order_number: string; ordered_at: string; status: string; channel: string; items: { name: string; quantity: number }[]; total: number; delivery_charge: number | null; erased_at: string | null; removed_by: string | null }
type Row = { kind: string; name: string; count: number; product?: string }
type Data = { from: string; days: Day[]; lists: Row[]; orders: Order[]; erased: Order[]; now: { carts: number | null; messages: number | null; bookings: number | null; products: number | null; soldOut: number | null } }

const RANGES = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']] as const
const STATUS: Record<string, string> = { received: 'New', accepted: 'Accepted', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' }
const PAGES: Record<string, string> = { '/': 'Home page', '/shop': 'Shop, all products', '/brands': 'Brands', '/blog': 'Blog', '/camps': 'Health camps', '/routine': 'Find my routine', '/how-to-order': 'How to order', '/contact': 'Contact', '/services': 'Services', '/videos': 'Videos', '/career': 'Career', '/account': 'My account', '/terms': 'Terms', '/privacy-policy': 'Privacy policy', '/other': 'Other pages' }
const pageName = (path: string) => PAGES[path] || (([, group, name]) => `${{ shop: 'Shop', brands: 'Brand', blog: 'Blog', camps: 'Camp' }[group] || group}: ${(name || '').replaceAll('-', ' ')}`)(path.split('/'))
const number = (value: number) => value.toLocaleString('en-IN')
const dayName = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const when = (time: string) => new Date(time).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kathmandu' })

function Tile({ label, value, before, note, money }: { label: string; value: number; before?: number; note?: string; money?: boolean }) {
  const show = money ? formatNPR : number
  return <div className="rounded-2xl border border-border bg-card p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-bold tracking-tight">{show(value)}</p><p className="mt-1 text-xs text-muted-foreground">{note ?? (before === undefined ? '' : `Before: ${show(before)}`)}</p></div>
}

/** One bar for each day. Pointing at a day, or moving there with the Tab key, shows its number. */
function DayChart({ title, days }: { title: string; days: { day: string; value: number }[] }) {
  const [at, setAt] = useState<number | null>(null)
  const most = Math.max(1, ...days.map((day) => day.value)), shown = at === null ? null : days[at]
  return (
    <figure className="panel">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold">{title}</span><span className="text-sm text-muted-foreground" aria-live="polite">{shown ? <>{dayName(shown.day)}: <strong className="text-foreground">{number(shown.value)}</strong></> : `Most on one day: ${number(Math.max(0, ...days.map((day) => day.value)))}`}</span></figcaption>
      <div className="mt-4 flex h-36 items-stretch border-b border-border" onPointerLeave={() => setAt(null)}>
        {days.map((day, index) => <div key={day.day} tabIndex={days.length > 31 ? -1 : 0} role="img" aria-label={`${dayName(day.day)}: ${number(day.value)}`} onPointerEnter={() => setAt(index)} onPointerDown={() => setAt(index)} onFocus={() => setAt(index)} onBlur={() => setAt(null)} className="flex min-w-0 flex-1 items-end justify-center px-px outline-offset-2"><div style={{ height: day.value ? `max(3px, ${(day.value / most) * 100}%)` : 0 }} className={`w-full max-w-10 rounded-t bg-primary ${at !== null && at !== index ? 'opacity-50' : ''}`} /></div>)}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-muted-foreground"><span>{dayName(days[0].day)}</span>{days.length > 1 && <span>{dayName(days[days.length - 1].day)}</span>}</div>
    </figure>
  )
}

function Bars({ title, rows, empty }: { title: string; rows: { label: string; count: number; href?: string }[]; empty: string }) {
  const most = Math.max(1, ...rows.map((row) => row.count))
  return (
    <section className="panel"><h2 className="font-semibold">{title}</h2>
      {rows.length ? <ul className="mt-3 space-y-3">{rows.map((row) => <li key={row.href || row.label} className="text-sm"><div className="flex justify-between gap-4"><span className="min-w-0 break-words">{row.href ? <a href={row.href} target="_blank" rel="noopener" className="hover:text-primary hover:underline">{row.label}</a> : row.label}</span><span className="shrink-0 font-medium">{number(row.count)}</span></div><div className="mt-1 h-1.5 rounded-full bg-muted"><div style={{ width: `${(row.count / most) * 100}%` }} className="h-full rounded-full bg-primary" /></div></li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">{empty}</p>}
    </section>
  )
}

/** Visitors, orders and other numbers of the website. Only the super admin opens this page. */
export default function AdminNumbers() {
  const [range, setRange] = useState(7)
  const [data, setData] = useState<(Data & { range: number }) | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(() => {
    let stopped = false
    adminFetch<Data>(`/api/admin/numbers?days=${range}`).then((answer) => { if (!stopped) { setData({ ...answer, range }); setError('') } }).catch((problem) => { if (!stopped) setError(errorText(problem)) })
    return () => { stopped = true }
  }, [range])
  useEffect(() => load(), [load])

  const chips = <div role="group" aria-label="Time" className="mb-5 flex flex-wrap gap-2">{RANGES.map(([value, label]) => <button key={value} type="button" aria-pressed={range === value} onClick={() => setRange(value)} className="chip">{label}</button>)}</div>
  const heading = <AdminHeading title="Website numbers" text="Visitors, page views and orders. Only you as super admin see this page." />
  if (!data) return <>{heading}{chips}{error ? <p role="alert" className="note-error">{error}</p> : <p className="text-muted-foreground">Loading…</p>}</>

  const inRange = (day: string) => day >= data.from
  const sum = (key: keyof Omit<Day, 'day'>, now: boolean) => data.days.filter(({ day }) => inRange(day) === now).reduce((total, day) => total + Number(day[key] || 0), 0)
  const orders = data.orders.filter((order) => inRange(nepalDay(Date.parse(order.ordered_at)))), before = data.orders.filter((order) => !orders.includes(order))
  const real = (list: Order[]) => list.filter((order) => order.status !== 'cancelled'), worth = (list: Order[]) => list.reduce((total, order) => total + Number(order.total), 0)
  const start = Date.parse(`${data.from}T00:00:00Z`), allDays = Array.from({ length: data.range }, (_, index) => new Date(start + index * 86_400_000).toISOString().slice(0, 10))
  const visits = allDays.map((day) => ({ day, value: Number(data.days.find((row) => row.day === day)?.visitors || 0) }))
  const perDay = allDays.map((day) => ({ day, value: orders.filter((order) => nepalDay(Date.parse(order.ordered_at)) === day).length }))
  const list = (kind: string) => data.lists.filter((row) => row.kind === kind)
  const products = list('page').filter((row) => row.product), pages = list('page').filter((row) => !row.product)
  const group = (label: (order: Order) => string) => [...orders.reduce((map, order) => map.set(label(order), (map.get(label(order)) || 0) + 1), new Map<string, number>())].map(([name, count]) => ({ label: name, count })).sort((a, b) => b.count - a.count)
  const sold = [...real(orders).flatMap((order) => order.items || []).reduce((map, item) => map.set(item.name, (map.get(item.name) || 0) + item.quantity), new Map<string, number>())].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count).slice(0, 10)
  const visitors = sum('visitors', true)

  return (
    <>
      {heading}{chips}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      <div className={data.range === range ? '' : 'opacity-60'} aria-busy={data.range !== range}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Visitors" value={visitors} before={sum('visitors', false)} />
          <Tile label="Page views" value={sum('views', true)} before={sum('views', false)} />
          <Tile label="Orders" value={orders.length} before={before.length} />
          <Tile label="Order value" value={worth(real(orders))} before={worth(real(before))} money />
          <Tile label="Added to cart" value={sum('carts', true)} before={sum('carts', false)} />
          <Tile label="Opened the cart" value={sum('checkouts', true)} before={sum('checkouts', false)} />
          <Tile label="WhatsApp buttons pressed" value={sum('chats', true)} before={sum('chats', false)} />
          <Tile label="Orders per 100 visitors" value={visitors ? Math.min(100, Math.round((orders.length / visitors) * 1000) / 10) : 0} note="how many visitors become customers" />
        </div>

        {data.range > 1 && <div className="mt-4 grid gap-4 lg:grid-cols-2"><DayChart key={`v${data.range}`} title="Visitors each day" days={visits} /><DayChart key={`o${data.range}`} title="Orders each day" days={perDay} /></div>}

        <section className="panel mt-4"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">Orders</h2><Link href="/admin/orders" className="text-link text-sm">Open Orders</Link></div>
          {orders.length ? <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[36rem] text-left text-sm"><thead className="text-muted-foreground"><tr>{['Order', 'Time', 'Products', 'Value', 'From', 'Status'].map((name) => <th key={name} scope="col" className="py-2 pr-4 font-medium">{name}</th>)}</tr></thead><tbody>{orders.slice(0, 50).map((order) => <tr key={order.order_number} className="border-t border-border align-top"><td className="whitespace-nowrap py-2 pr-4">{order.order_number}</td><td className="whitespace-nowrap py-2 pr-4">{when(order.ordered_at)}</td><td className="py-2 pr-4">{(order.items || []).map((item) => `${item.quantity} × ${item.name}`).join(', ')}</td><td className="whitespace-nowrap py-2 pr-4">{formatNPR(Number(order.total))}</td><td className="py-2 pr-4">{order.channel === 'whatsapp' ? 'WhatsApp' : 'Website'}</td><td className="py-2">{STATUS[order.status] || order.status}{order.erased_at && <span className="block text-xs text-muted-foreground">deleted forever</span>}</td></tr>)}</tbody></table>{orders.length > 50 && <p className="mt-2 text-sm text-muted-foreground">The newest 50 of {number(orders.length)}.</p>}</div> : <p className="mt-3 text-sm text-muted-foreground">No orders in this time.</p>}
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <Bars title="Most visited products" rows={products.map((row) => ({ label: row.product!, count: row.count, href: row.name }))} empty="No product was opened yet." />
          <Bars title="Most added to the cart" rows={list('cart').map((row) => ({ label: row.product!, count: row.count, href: `/products/${row.name}` }))} empty="Nothing was added to a cart yet." />
          <Bars title="Most ordered products" rows={sold} empty="No orders in this time." />
          <Bars title="Most visited pages" rows={pages.map((row) => ({ label: pageName(row.name), count: row.count, href: row.name === '/other' ? undefined : row.name }))} empty="No page was opened yet." />
          <Bars title="Where visitors come from" rows={list('from').map((row) => ({ label: row.name, count: row.count }))} empty="No visitors yet." />
          <Bars title="Phone or computer" rows={list('device').map((row) => ({ label: row.name, count: row.count }))} empty="No visitors yet." />
          <Bars title="Orders by status" rows={group((order) => STATUS[order.status] || order.status)} empty="No orders in this time." />
          <Bars title="WhatsApp or Website" rows={group((order) => (order.channel === 'whatsapp' ? 'WhatsApp' : 'Website'))} empty="No orders in this time." />
        </div>

        <Others now={data.now} />
        <section className="panel mt-4"><h2 className="font-semibold">Orders deleted forever</h2><p className="mt-1 text-sm text-muted-foreground">They are not in Orders any more. The customer’s details are gone.</p>
          {data.erased.length ? <ul className="mt-3 divide-y divide-border text-sm">{data.erased.map((order) => <li key={order.order_number} className="py-2"><span className="font-medium">{order.order_number}</span> · {formatNPR(Number(order.total))} · {STATUS[order.status] || order.status} · deleted {when(order.erased_at!)}{order.removed_by && (order.removed_by === 'automatic' ? ', moved to Deleted by itself after delivery' : `, moved to Deleted by ${order.removed_by}`)}</li>)}</ul> : <p className="mt-3 text-sm text-muted-foreground">None in this time.</p>}
        </section>
        <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">Counting visitors starts on the day this page went live. A visitor is one browser on one day. Computers and phones where somebody of the team is signed in are not counted, and neither are search robots. The website does not save who the visitor is.</p>
      </div>
    </>
  )
}

function Others({ now }: { now: Data['now'] }) {
  const rows: [string, number | null][] = [['Carts waiting now', now.carts], ['Messages in this time', now.messages], ['Camp bookings in this time', now.bookings], ['Products on the website', now.products], ['Products sold out', now.soldOut]]
  const shown: ReactNode[] = rows.filter(([, value]) => value !== null).map(([label, value]) => <div key={label} className="flex justify-between gap-4 border-t border-border py-2 first:border-t-0"><dt className="text-muted-foreground">{label}</dt><dd className="font-medium">{number(value!)}</dd></div>)
  return <section className="panel mt-4"><h2 className="font-semibold">Other numbers</h2><dl className="mt-2 text-sm">{shown}</dl></section>
}
