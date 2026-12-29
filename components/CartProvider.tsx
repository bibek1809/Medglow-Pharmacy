'use client'

import { usePathname } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ShoppingBag } from 'lucide-react'
import CheckoutDrawer from '@/components/CheckoutDrawer'
import { canOrder, formatNPR, type CardProduct } from '@/lib/product-types'
import { countOnSite } from '@/lib/site-count'

export type CartLine = { product: CardProduct; quantity: number }
export type Customer = { id: string; name: string; email: string; admin?: boolean; staff?: boolean }
type Cart = {
  loginOn: boolean
  user: Customer | null
  signOut: () => void
  leaving: boolean
  lines: CartLine[]
  count: number
  add: (product: CardProduct) => void
  setQuantity: (id: string, quantity: number) => void
  clear: () => void
  openCart: () => void
  markSoldOut: (slugs: string[]) => void
  setPrices: (prices: NewPrice[]) => void
}
export type NewPrice = { slug: string; price: number; oldPrice: number | null }

/** Sent before signing out. A listener can add a promise to the list to finish saving first. */
export const BEFORE_SIGN_OUT = 'medglow-before-sign-out'

const STORAGE_KEY = 'medglow-cart-v2'
const OWNER_KEY = 'medglow-cart-owner' // whose saved cart this browser holds
const UNSAVED_KEY = 'medglow-cart-unsaved' // '1' while a change has not reached the account yet
const MAX_QUANTITY = 20
const store = {
  get(key: string) { try { return localStorage.getItem(key) } catch { return null } },
  set(key: string, value: string | null) { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value) } catch { /* storage is off */ } },
}

/** Both carts together, for someone who filled a cart before signing in. */
function mergeCarts(first: CartLine[], second: CartLine[]) {
  const merged = new Map(first.map((line) => [line.product.slug, line]))
  for (const line of second) {
    const same = merged.get(line.product.slug)
    merged.set(line.product.slug, same ? { product: same.product, quantity: Math.max(same.quantity, line.quantity) } : line)
  }
  return [...merged.values()].slice(0, 50)
}
const CartContext = createContext<Cart | null>(null)

export function useCart() {
  const cart = useContext(CartContext)
  if (!cart) throw new Error('useCart must be used inside CartProvider')
  return cart
}

function readSaved(): CartLine[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    if (!Array.isArray(saved)) return []
    return saved.filter((line) => line && typeof line.product?.id === 'string' && typeof line.product?.slug === 'string' && typeof line.product?.name === 'string' && typeof line.product?.price === 'number' && Number.isInteger(line.quantity) && line.quantity > 0).slice(0, 50).map((line) => ({ ...line, quantity: Math.min(MAX_QUANTITY, line.quantity) }))
  } catch {
    return []
  }
}

/** One cart for the whole website. Final prices always come from the server when the order is sent. */
export default function CartProvider({ children, loginOn = false }: { children: ReactNode; loginOn?: boolean }) {
  const [lines, setLines] = useState<CartLine[]>([])
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState(false)
  const [user, setUser] = useState<Customer | null>(null)
  const [loginProblem, setLoginProblem] = useState('')
  const syncing = useRef(false)
  const isAdmin = /^\/(admin|staff)(\/|$)/.test(usePathname() || '')

  useEffect(() => {
    setLines(readSaved()); setLoaded(true)
    if (/^\/(admin|staff)(\/|$)/.test(window.location.pathname)) return // the team login shows its own messages
    // After signing in from the checkout, the customer returns to the open cart.
    const url = new URL(window.location.href)
    const checkout = url.searchParams.has('checkout')
    const failed = url.searchParams.get('login')
    // A cart that came along from inside a social app. The server looks up every product and its price.
    const sent = (url.searchParams.get('cart') || '').split(',').slice(0, 50).flatMap((part) => { const [slug, amount] = part.split(':'); return slug && Number(amount) > 0 ? [{ id: slug, slug, quantity: Math.min(MAX_QUANTITY, Math.floor(Number(amount))) }] : [] })
    if (sent.length) store.set(UNSAVED_KEY, '1')
    if (sent.length) fetch('/api/cart-prices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: sent }) }).then((response) => (response.ok ? response.json() : null)).then((data: { products: CardProduct[] } | null) => {
      const amounts = new Map(sent.map((item) => [item.slug, item.quantity]))
      const brought = (data?.products || []).filter(canOrder).map((product) => ({ product, quantity: amounts.get(product.slug) || 1 }))
      setLines((here) => mergeCarts(here, brought))
    }).catch(() => { /* the customer adds the products again */ })
    if (!checkout && !failed && !sent.length) return
    if (checkout) setOpen(true)
    if (failed) setLoginProblem(failed === 'unavailable' ? 'Google sign-in is not ready right now. Please try again soon, or message us on WhatsApp.' : 'Google sign-in did not finish. Please try again.')
    url.searchParams.delete('checkout'); url.searchParams.delete('cart'); url.searchParams.delete('login')
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }, [])

  // Signed in: bring the saved cart to this device.
  useEffect(() => {
    if (!loginOn || isAdmin || user) return
    let stopped = false
    fetch('/api/account', { cache: 'no-store' }).then((response) => response.json()).then((data: { user: Customer | null; cart: CartLine[] | null }) => {
      if (stopped || !data?.user) return
      const saved = data.cart
      if (Array.isArray(saved)) {
        const sameOwner = store.get(OWNER_KEY) === data.user.id
        if (!sameOwner) { setLines((here) => mergeCarts(here, saved)); store.set(UNSAVED_KEY, '1') }
        else if (store.get(UNSAVED_KEY) !== '1') setLines(saved)
        store.set(OWNER_KEY, data.user.id)
        syncing.current = true
      }
      setUser(data.user)
    }).catch(() => { /* the cart still works on this device */ })
    return () => { stopped = true }
  }, [loginOn, isAdmin, user])

  // Every later change is saved to the account, shortly after the last click.
  useEffect(() => {
    if (!user || !syncing.current) return
    store.set(UNSAVED_KEY, '1')
    const timer = window.setTimeout(() => {
      fetch('/api/account', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: lines.map((line) => ({ id: line.product.id, slug: line.product.slug, quantity: line.quantity })) }) })
        .then((response) => { if (response.ok) store.set(UNSAVED_KEY, null) })
        .catch(() => { /* saved with the next change */ })
    }, 400)
    return () => window.clearTimeout(timer)
  }, [lines, user])
  useEffect(() => {
    if (!loaded) return
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lines)) } catch { /* storage is off */ }
  }, [lines, loaded])

  // Prices can change while products wait in the cart: check them on every visit and when the cart opens.
  const latest = useRef(lines)
  latest.current = lines
  const hasLines = lines.length > 0
  useEffect(() => {
    if (!loaded || isAdmin || !hasLines) return
    let stopped = false
    const items = latest.current.map((line) => ({ id: line.product.id, slug: line.product.slug, quantity: line.quantity }))
    fetch('/api/cart-prices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items }) }).then((response) => (response.ok ? response.json() : null)).then((data: { products: CardProduct[] } | null) => {
      if (stopped || !Array.isArray(data?.products)) return
      const today = new Map(data.products.map((product) => [product.slug, product]))
      const checked = new Set(items.map((item) => item.slug))
      setLines((current) => {
        const next = current.map((line) => {
          if (!checked.has(line.product.slug)) return line
          const product = today.get(line.product.slug)
          const price = product?.price ?? line.product.price
          const inStock = Boolean(product && canOrder(product)) // a product that left the shop cannot be ordered either
          const oldPrice = product ? product.oldPrice : line.product.oldPrice
          return price !== line.product.price || oldPrice !== line.product.oldPrice || inStock !== line.product.inStock ? { ...line, product: { ...line.product, price, oldPrice, inStock } } : line
        })
        return next.some((line, index) => line !== current[index]) ? next : current
      })
    }).catch(() => { /* the order itself always uses the live price */ })
    return () => { stopped = true }
  }, [loaded, isAdmin, hasLines, open])

  const setQuantity = useCallback((id: string, quantity: number) => setLines((current) => quantity <= 0
    ? current.filter((line) => line.product.id !== id)
    : current.map((line) => (line.product.id === id ? { ...line, quantity: Math.min(MAX_QUANTITY, quantity) } : line))), [])
  const add = useCallback((product: CardProduct) => {
    if (!canOrder(product)) return
    countOnSite('cart', product.slug)
    setLines((current) => current.some((line) => line.product.id === product.id)
      ? current.map((line) => (line.product.id === product.id ? { product, quantity: Math.min(MAX_QUANTITY, line.quantity + 1) } : line))
      : [...current, { product, quantity: 1 }])
  }, [])
  const clear = useCallback(() => setLines([]), [])
  // The cart stays in the account, and leaves this device, which other people may use.
  const [leaving, setLeaving] = useState(false)
  const signOut = useCallback(async () => {
    setLeaving(true)
    const saving: Promise<unknown>[] = []
    window.dispatchEvent(new CustomEvent(BEFORE_SIGN_OUT, { detail: saving }))
    // Saving the chat may never hold up signing out for long.
    await Promise.race([Promise.allSettled(saving), new Promise((done) => setTimeout(done, 2_000))])
    const gone = await fetch('/api/account', { method: 'DELETE', signal: AbortSignal.timeout(15_000) }).then((response) => response.ok, () => false)
    if (!gone) { setLeaving(false); window.alert('You are still signed in. Please check your internet and try again.'); return }
    syncing.current = false
    for (const key of [STORAGE_KEY, OWNER_KEY, UNSAVED_KEY, 'medglow-checkout-details']) store.set(key, null)
    try { for (const key of ['medglow-chat', 'medglow-chat-saved', 'medglow-chat-owner', 'medglow-hello']) sessionStorage.removeItem(key) } catch { /* storage is off */ }
    window.location.assign('/')
  }, [])
  const openCart = useCallback(() => setOpen(true), [])
  const markSoldOut = useCallback((slugs: string[]) => setLines((current) => current.map((line) => (slugs.includes(line.product.slug) ? { ...line, product: { ...line.product, inStock: false } } : line))), [])

  const setPrices = useCallback((prices: NewPrice[]) => setLines((current) => current.map((line) => {
    const now = prices.find((item) => item.slug === line.product.slug)
    return now ? { ...line, product: { ...line.product, price: now.price, oldPrice: now.oldPrice ?? undefined } } : line
  })), [])

  const count = lines.reduce((total, line) => total + line.quantity, 0)
  const subtotal = lines.reduce((total, line) => total + (canOrder(line.product) ? (line.product.price || 0) * line.quantity : 0), 0)
  const value = useMemo(() => ({ loginOn, user, signOut, leaving, lines, count, add, setQuantity, clear, openCart, markSoldOut, setPrices }), [loginOn, user, signOut, leaving, lines, count, add, setQuantity, clear, openCart, markSoldOut, setPrices])

  return (
    <CartContext.Provider value={value}>
      {children}
      {loginProblem && <div role="alert" className="fixed inset-x-4 top-20 z-50 mx-auto flex max-w-md items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 text-sm shadow-xl"><p>{loginProblem}</p><button type="button" onClick={() => setLoginProblem('')} className="btn btn-outline btn-small">Close</button></div>}
      {!isAdmin && count > 0 && !open && (
        <aside aria-label="Your cart" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 py-3 backdrop-blur">
          <div className="wrap flex items-center justify-between gap-3 pr-24 sm:pr-28">
            <p className="text-sm" aria-live="polite"><strong>{count} item{count === 1 ? '' : 's'}</strong><span className="block whitespace-nowrap text-muted-foreground">{formatNPR(subtotal)}</span></p>
            <button type="button" onClick={openCart} className="btn btn-primary"><ShoppingBag className="size-4" aria-hidden="true" />Order now</button>
          </div>
        </aside>
      )}
      {!isAdmin && open && <CheckoutDrawer lines={lines} onQuantity={setQuantity} onClose={() => setOpen(false)} onOrdered={clear} />}
    </CartContext.Provider>
  )
}
