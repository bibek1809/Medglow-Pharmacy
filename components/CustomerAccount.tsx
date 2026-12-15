'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { LogOut, RotateCcw } from 'lucide-react'
import { GoogleButton, isInsideSocialApp } from '@/components/AccountMenu'
import { useCart, type CartLine } from '@/components/CartProvider'
import { campDate, campTitle, statusLabel } from '@/lib/camps'
import { formatNPR } from '@/lib/product-types'

type Order = { number: string; status: string; statusLabel: string; subtotal: number; date: string; items: { name: string; quantity: number }[]; again: CartLine[] }
type Booking = { id: string; booking_number: string; camp_id: string; camp_date: string | null; full_name: string; status: string }

const STEPS = ['received', 'accepted', 'packed', 'out_for_delivery', 'delivered']

/** Everything a signed-in customer has with us: orders, order again, and camp bookings. */
export default function CustomerAccount() {
  const { loginOn, user, signOut, add, setQuantity, openCart } = useCart()
  const [state, setState] = useState<'loading' | 'out' | 'ready' | 'error'>('loading')
  const [orders, setOrders] = useState<Order[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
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

  const orderAgain = (order: Order) => {
    for (const { product, quantity } of order.again) { add(product); setQuantity(product.id, quantity) }
    openCart()
  }

  if (state === 'out') return (
    <>
      <h1 className="display mt-5">Sign in to your account</h1>
      <p className="mt-3 max-w-xl leading-relaxed text-muted-foreground">See your orders, order the same things again, and manage your health camp bookings.</p>
      <div className="mt-7">
        {!loginOn ? <p className="note-ok">Sign-in is not ready yet. You can order without an account, and <Link href="/track" className="text-link">track an order</Link> with its number.</p>
          : inApp ? <p className="note-ok">Google sign-in does not work inside this app. Open medglowpharmacy.com.np in Chrome or Safari to sign in.</p>
            : <GoogleButton className="px-7" />}
      </div>
    </>
  )
  return (
    <>
      <h1 className="display mt-5">{user?.name ? `Namaste, ${user.name.split(' ')[0]}` : 'My account'}</h1>
      {user && <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-muted-foreground"><span className="break-all">{user.email}</span><button type="button" onClick={signOut} className="inline-flex min-h-11 items-center gap-2 font-medium text-primary underline underline-offset-4"><LogOut className="size-4" aria-hidden="true" />Sign out</button></p>}
      {state === 'loading' && <p role="status" className="mt-8 text-muted-foreground">Loading your orders…</p>}
      {state === 'error' && <div role="alert" className="note-error mt-8 flex flex-wrap items-center justify-between gap-3"><p>Your orders could not be loaded.</p><button type="button" onClick={load} className="btn btn-outline btn-small">Try again</button></div>}
      {state === 'ready' && <>
        <section className="mt-10" aria-labelledby="orders-title">
          <h2 id="orders-title" className="heading">My orders</h2>
          {orders.length === 0 ? <p className="mt-4 text-muted-foreground">No orders yet. Orders you place while signed in appear here. <Link href="/shop" className="text-link">Go to the shop</Link></p> : (
            <ul className="mt-5 space-y-4">
              {orders.map((order) => {
                const step = STEPS.indexOf(order.status)
                return (
                  <li key={order.number} className="panel">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1"><h3 className="font-semibold">{order.number}</h3><p className="text-sm text-muted-foreground">{new Date(order.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
                    <p className={`mt-3 text-sm font-semibold ${step < 0 ? 'text-destructive' : 'text-primary'}`}>{order.statusLabel}</p>
                    {step >= 0 && <div aria-hidden="true" className="mt-2 grid grid-cols-5 gap-1.5">{STEPS.map((name, index) => <span key={name} className={`h-1.5 rounded-full ${index <= step ? 'bg-primary' : 'bg-secondary'}`} />)}</div>}
                    <ul className="mt-4 space-y-1 text-sm">{order.items.map((item, index) => <li key={index}>{item.name} × {item.quantity}</li>)}</ul>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p><strong>{formatNPR(order.subtotal)}</strong> <span className="text-sm text-muted-foreground">+ delivery</span></p>{order.again.length > 0 && <button type="button" onClick={() => orderAgain(order)} className="btn btn-outline"><RotateCcw className="size-4" aria-hidden="true" />Order again</button>}</div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
        <section className="mt-12" aria-labelledby="bookings-title">
          <h2 id="bookings-title" className="heading">My camp bookings</h2>
          {bookings.length > 0 && <ul className="mt-5 divide-y divide-border border-y border-border">{bookings.map((booking) => <li key={booking.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-4"><div><p className="font-semibold">{campTitle(booking.camp_id)}</p><p className="text-sm text-muted-foreground">{booking.full_name}, {campDate(booking.camp_date) || 'date coming soon'}</p></div><p className="text-sm font-medium">{statusLabel(booking.status)}</p></li>)}</ul>}
          <p className="mt-4 text-muted-foreground">{bookings.length ? 'Change or cancel a booking on the camps page.' : 'No bookings yet.'} <Link href="/camps" className="text-link">{bookings.length ? 'Open health camps' : 'See the health camps'}</Link></p>
        </section>
      </>}
    </>
  )
}
