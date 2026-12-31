'use client'

import Link from '@/components/AppLink'
import { useEffect, useState } from 'react'
import { CalendarCheck, ImageOff, MessageSquare, MessagesSquare, Megaphone, PackageX, Plus, ShoppingBag, ShoppingCart } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import type { SavedCart } from '@/components/AdminCarts'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText, whatsAppLink } from '@/lib/admin-client'
import { CHANNEL_NAMES } from '@/lib/chat-types'
import { orderSocial, type OrderChat } from '@/lib/order-channel'
import { splitLocation } from '@/lib/delivery-places'
import { formatNPR, type AdminProduct } from '@/lib/product-types'

type Order = { id: string; order_number: string; customer_name: string; customer_phone: string; location: string; subtotal: number; status: string; is_test: boolean; created_at: string; status_history?: { status: string; at: string; chat?: OrderChat }[] }
type Booking = { id: string; booking_number: string; camp_title: string; full_name: string; phone: string; status: string }
type Message = { id: string; status?: string }

const isNew = (status?: string) => !status || ['pending', 'inquiry received'].includes(status.toLowerCase())

export default function AdminHome() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [bookings, setBookings] = useState<Booking[] | null>(null)
  const [carts, setCarts] = useState<SavedCart[] | null>(null)
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [products, setProducts] = useState<AdminProduct[] | null>(null)
  const [chats, setChats] = useState<number | null>(null)
  const [notices, setNotices] = useState<{ text: string; again: boolean }[]>([])
  const [trying, setTrying] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  useEffect(() => {
    const problem = (name: string) => (error: unknown) => setErrors((list) => [...list, `${name}: ${errorText(error)}`])
    adminFetch<{ orders: Order[] }>('/api/admin/orders').then((data) => setOrders((data.orders || []).filter((order) => !order.is_test))).catch(problem('Orders'))
    adminFetch<{ carts: SavedCart[] }>('/api/admin/carts').then((data) => setCarts((data.carts || []).filter((cart) => !cart.team))).catch(problem('Carts'))
    adminFetch<{ bookings: Booking[] }>('/api/admin/camps').then((data) => setBookings(data.bookings || [])).catch(problem('Camps'))
    adminFetch<{ inquiries: Message[] }>('/api/admin/inquiries').then((data) => setMessages(data.inquiries || [])).catch(problem('Messages'))
    adminFetch<{ waiting: number }>('/api/admin/chats?count=1').then((data) => setChats(data.waiting)).catch(problem('Chats'))
    adminFetch<{ products: AdminProduct[] }>('/api/admin/catalog-products').then((data) => setProducts(data.products || [])).catch(problem('Products'))
  }, [])

  // Emails that failed while nobody was looking.
  const loadNotices = () => adminFetch<{ notices: { text: string; again: boolean }[] }>('/api/admin/notices').then((data) => setNotices(data.notices || [])).catch(() => { /* only a warning */ })
  useEffect(() => { loadNotices() }, [])
  async function tryAgain() {
    setTrying(true)
    await fetch('/api/timer', { cache: 'no-store' }).catch(() => null)
    await loadNotices(); setTrying(false)
  }

  const waiting = orders?.filter((order) => order.status === 'received') || []
  const newBookings = bookings?.filter((booking) => booking.status === 'new') || []
  const today = new Date().toDateString()
  const todayOrders = orders?.filter((order) => new Date(order.created_at).toDateString() === today && order.status !== 'cancelled') || []
  const hour = new Date().getHours()
  const tiles = [
    { href: '/admin/orders', label: 'Orders to accept', value: orders && waiting.length, icon: ShoppingBag, urgent: waiting.length > 0 },
    { href: '/admin/camps', label: 'Camp bookings to accept', value: bookings && newBookings.length, icon: CalendarCheck, urgent: newBookings.length > 0 },
    { href: '/admin/carts', label: 'Carts not ordered', value: carts && carts.length, icon: ShoppingCart, urgent: false },
    { href: '/admin/social', label: 'Social media chats to answer', value: chats, icon: MessagesSquare, urgent: !!chats },
    { href: '/admin/messages', label: 'New website messages', value: messages && messages.filter((item) => isNew(item.status)).length, icon: MessageSquare, urgent: false },
    { href: '/admin/products?show=no-photo', label: 'Products without a photo', value: products && products.filter((item) => !item.photo).length, icon: ImageOff, urgent: false },
    { href: '/admin/products?show=out', label: 'Products out of stock', value: products && products.filter((item) => !item.inStock).length, icon: PackageX, urgent: false },
  ]

  return (
    <>
      <AdminHeading title={!orders ? 'Today' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'} text={orders ? `${todayOrders.length} website order${todayOrders.length === 1 ? '' : 's'} today, worth ${formatNPR(todayOrders.reduce((total, order) => total + Number(order.subtotal), 0))}` : 'Loading today’s orders…'}>
        <Link data-edit href="/admin/products?new=1" className="btn btn-primary"><Plus className="size-4" aria-hidden="true" />Add product</Link>
        <Link data-edit href="/admin/notices" className="btn btn-outline"><Megaphone className="size-4" aria-hidden="true" />Post notice</Link>
      </AdminHeading>
      {notices.map((notice) => <div key={notice.text} role="alert" className="note-error mb-3 flex flex-wrap items-center justify-between gap-3"><p>{notice.text}</p>{notice.again && <button type="button" disabled={trying} onClick={tryAgain} className="btn btn-outline btn-small">{trying ? 'Trying…' : 'Try again'}</button>}</div>)}
      {errors.map((error) => <p key={error} role="alert" className="note-error mb-3">{error}</p>)}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        {tiles.map(({ href, label, value, icon: Icon, urgent }) => <Link key={label} href={href} className={`rounded-2xl border p-4 transition-colors hover:border-primary sm:p-5 ${urgent ? 'border-accent bg-amber-50' : 'border-border bg-card'}`}><Icon className="size-5 text-primary" aria-hidden="true" /><p className="mt-3 text-3xl font-bold tabular-nums">{value ?? '–'}</p><p className="mt-0.5 text-sm text-muted-foreground">{label}</p></Link>)}
      </div>
      <section className="mt-9" aria-labelledby="waiting-title">
        <div className="mb-3 flex items-center justify-between gap-4"><h2 id="waiting-title" className="text-lg font-semibold">Orders waiting</h2><Link href="/admin/orders" className="text-link text-sm">All orders</Link></div>
        {orders && !waiting.length && <AdminEmpty>No orders are waiting. New ones will show up here.</AdminEmpty>}
        <ul className="space-y-3">{waiting.slice(0, 5).map((order) => <li key={order.id} className="panel flex flex-wrap items-center justify-between gap-4 !p-4"><div className="min-w-0"><p className="font-semibold">{order.customer_name} · {formatNPR(Number(order.subtotal))}</p><p className="text-sm text-muted-foreground">{orderSocial(order.status_history) ? `Social media: ${CHANNEL_NAMES[orderSocial(order.status_history)!]}` : 'Website: call the customer'} · {order.order_number}</p><p className="mt-0.5 text-sm"><strong>{splitLocation(order.location).place || 'Address'}</strong>: {splitLocation(order.location).address}</p></div><div className="flex gap-2">{(orderSocial(order.status_history) ?? 'whatsapp') === 'whatsapp' && <a href={whatsAppLink(order.customer_phone)} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small"><WhatsAppIcon className="size-4" />Chat</a>}<Link href="/admin/orders" className="btn btn-primary btn-small">Open</Link></div></li>)}</ul>
      </section>
      {newBookings.length > 0 && <section className="mt-9" aria-labelledby="bookings-title">
        <div className="mb-3 flex items-center justify-between gap-4"><h2 id="bookings-title" className="text-lg font-semibold">Camp bookings waiting</h2><Link href="/admin/camps" className="text-link text-sm">All bookings</Link></div>
        <ul className="space-y-3">{newBookings.slice(0, 5).map((booking) => <li key={booking.id} className="panel flex flex-wrap items-center justify-between gap-4 !p-4"><div className="min-w-0"><p className="font-semibold">{booking.full_name} · {booking.camp_title}</p><p className="text-sm text-muted-foreground">{booking.booking_number}</p></div><div className="flex gap-2"><a href={whatsAppLink(booking.phone)} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small"><WhatsAppIcon className="size-4" />Chat</a><Link href="/admin/camps" className="btn btn-primary btn-small">Open</Link></div></li>)}</ul>
      </section>}
    </>
  )
}
