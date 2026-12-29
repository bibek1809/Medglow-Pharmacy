'use client'

import Link from '@/components/AppLink'
import { useCallback, useEffect, useState } from 'react'
import { LogOut, RotateCcw } from 'lucide-react'
import { GoogleButton, isInsideSocialApp, OpenInBrowser } from '@/components/AccountMenu'
import { useCart, type CartLine } from '@/components/CartProvider'
import { statusLabel } from '@/lib/camps'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { formatNPR } from '@/lib/product-types'
import { siteConfig } from '@/lib/site-config'

type Order = { number: string; status: string; statusLabel: string; subtotal: number; deliveryCharge: number | null; date: string; mayCancel: boolean; items: { name: string; quantity: number }[]; again: CartLine[] }
type Booking = { id: string; booking_number: string; camp_title: string; when: string; full_name: string; status: string }

/** Opens a chat with the shop, with the details of the order already typed. */
const damagedLink = (order: Order) => `${siteConfig.whatsapp}?text=${encodeURIComponent([`Namaste MedGlow Pharmacy, a product in my order arrived damaged and I would like to change it.`, '', `Order: ${order.number}`, `Date: ${new Date(order.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, ...order.items.map((item) => `• ${item.name} × ${item.quantity}`), `Total: ${formatNPR(order.subtotal)}`, '', 'Damaged product: ', 'I will send a photo of the damage now.'].join('\n'))}`

/** Everything a signed-in customer has with us: orders, order again, and camp bookings. */
export default function CustomerAccount() {
  const { loginOn, user, signOut, leaving, add, setQuantity, openCart } = useCart()
  const [state, setState] = useState<'loading' | 'out' | 'ready' | 'error'>('loading')
  const [orders, setOrders] = useState<Order[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [askNumber, setAskNumber] = useState('') // the order that is about to be cancelled
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ number: string; text: string; bad?: boolean } | null>(null)
  const [inApp, setInApp] = useState(false)

  const load = useCallback(async () => {
    setState('loading')
    try {
      const response = await fetch('/api/account/orders', { cache: 'no-store' })
      if (response.status === 401) { setState('out'); return }
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setOrders(data.orders || [])
      const camps = await fetch('/api/camps', { cache: 'no-store' }).then((result) => result.json()).catch(() => ({}))
      setBookings(camps.bookings || [])
      setState('ready')
    } catch { setState('error') }
  }, [])
  useEffect(() => { setInApp(isInsideSocialApp()); load() }, [load])

  async function cancel(number: string) {
    setBusy(true); setNote(null)
    try {
      const response = await fetch('/api/account/orders', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ number }) })
      const data = await response.json().catch(() => ({}))
      if (response.ok) setOrders((list) => list.map((order) => (order.number === number ? { ...order, status: 'cancelled', mayCancel: false } : order)))
      else if (response.status === 409) setOrders((list) => list.map((order) => (order.number === number ? { ...order, mayCancel: false } : order)))
      setNote(response.ok ? { number, text: 'Your order is cancelled.' } : { number, text: data.error || 'The order could not be cancelled. Please try again.', bad: true })
    } catch { setNote({ number, text: 'No internet connection. The order was not cancelled.', bad: true }) }
    setAskNumber(''); setBusy(false)
  }

  const orderAgain = (order: Order) => {
    for (const { product, quantity } of order.again) { add(product); setQuantity(product.id, quantity) }
    openCart()
  }

  if (state === 'out') return (
    <>
      <h1 className="display mt-5">Sign in to your account</h1>
      <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">See your orders, order the same things again, and manage your health camp bookings.</p>
      <div className="mt-7">
        {!loginOn ? <p className="note-ok">Sign-in is not ready right now. Please try again soon, or message us on WhatsApp.</p>
          : inApp ? <div className="max-w-sm"><OpenInBrowser /></div>
            : <GoogleButton className="px-7" />}
      </div>
    </>
  )
  return (
    <>
      <h1 className="display mt-5">{user?.name ? `Namaste, ${user.name.split(' ')[0]}` : 'My account'}</h1>
      {user && <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground"><span className="break-all">{user.email}</span><button type="button" onClick={signOut} disabled={leaving} className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline underline-offset-4"><LogOut className="size-4" aria-hidden="true" />{leaving ? 'Signing out…' : 'Sign out'}</button></p>}
      {state === 'loading' && <p role="status" className="mt-8 text-muted-foreground">Loading your orders…</p>}
      {state === 'error' && <div role="alert" className="note-error mt-8 flex flex-wrap items-center justify-between gap-3"><p>Your orders could not be loaded.</p><button type="button" onClick={load} className="btn btn-outline btn-small">Try again</button></div>}
      {state === 'ready' && <>
        <section className="mt-10" aria-labelledby="orders-title">
          <h2 id="orders-title" className="heading">My orders</h2>
          <p className="mt-2 text-muted-foreground">For news about an order, call {siteConfig.phoneLabel} or message us on WhatsApp with its number. If something arrives damaged, we change it. We do not take back products for other reasons.</p>
          {orders.length === 0 ? <p className="mt-4 text-muted-foreground">No orders yet. Your orders will appear here. <Link href="/shop" className="text-link">Go to the shop</Link></p> : (
            <ul className="mt-5 space-y-4">
              {orders.map((order) => (
                  <li key={order.number} className="panel">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h3 className="font-semibold">{order.number}{order.status === 'cancelled' && <span className="ml-2 rounded-full bg-red-50 px-2.5 py-0.5 text-sm font-medium text-red-800">Cancelled</span>}</h3><p className="text-sm text-muted-foreground">{new Date(order.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
                    <ul className="mt-4 space-y-1 text-sm">{order.items.map((item, index) => <li key={index}>{item.name} × {item.quantity}</li>)}</ul>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p><strong>{formatNPR(order.subtotal + Number(order.deliveryCharge ?? 0))}</strong> <span className="text-sm text-muted-foreground">{order.deliveryCharge === null ? '+ delivery' : Number(order.deliveryCharge) ? `with ${formatNPR(Number(order.deliveryCharge))} delivery` : 'with free delivery'}</span></p>{order.again.length > 0 && <button type="button" onClick={() => orderAgain(order)} className="btn btn-outline"><RotateCcw className="size-4" aria-hidden="true" />Order again</button>}</div>
                    {note?.number === order.number && <p role={note.bad ? 'alert' : 'status'} className={`mt-4 ${note.bad ? 'note-error' : 'note-ok'}`}>{note.text}</p>}
                    {askNumber === order.number
                      ? <div role="alert" className="mt-4 rounded-xl border border-border bg-muted p-4 text-sm"><p className="font-medium">Cancel this order?</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => cancel(order.number)} className="btn btn-small bg-red-700 text-white hover:bg-red-800">{busy ? 'Cancelling…' : 'Yes, cancel it'}</button><button type="button" disabled={busy} onClick={() => setAskNumber('')} className="btn btn-outline btn-small">Keep it</button></div></div>
                      : order.mayCancel ? <button type="button" onClick={() => { setAskNumber(order.number); setNote(null) }} className="mt-3 min-h-11 text-sm font-medium text-red-800 underline underline-offset-4">Cancel this order</button>
                        : order.status !== 'cancelled' && <a href={damagedLink(order)} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary underline underline-offset-4"><WhatsAppIcon className="size-4" />Something arrived damaged?</a>}
                  </li>
              ))}
            </ul>
          )}
        </section>
        <section className="mt-12" aria-labelledby="bookings-title">
          <h2 id="bookings-title" className="heading">My camp bookings</h2>
          {bookings.length > 0 && <ul className="mt-5 divide-y divide-border border-y border-border">{bookings.map((booking) => <li key={booking.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-4"><div><p className="font-semibold">{booking.camp_title}</p><p className="text-sm text-muted-foreground">{booking.full_name}, {booking.when}</p></div><p className="text-sm font-medium">{statusLabel(booking.status)}</p></li>)}</ul>}
          <p className="mt-4 text-muted-foreground">{bookings.length ? 'Change or cancel a booking on the camps page.' : 'No bookings yet.'} <Link href="/camps" className="text-link">{bookings.length ? 'Open health camps' : 'See the health camps'}</Link></p>
        </section>
      </>}
    </>
  )
}
