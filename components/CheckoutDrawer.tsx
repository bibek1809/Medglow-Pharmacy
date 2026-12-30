'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Minus, Phone, Plus, ShoppingBag, X } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { GoogleButton, isInsideSocialApp, OpenInBrowser } from '@/components/AccountMenu'
import PlacePicker, { useDelivery } from '@/components/PlacePicker'
import ProductPhoto from '@/components/ProductPhoto'
import { useCart, type CartLine } from '@/components/CartProvider'
import { chargeFor, DELIVERY_PARTNER, FREE_DELIVERY_FROM, HOLD_CHARGE, OTHER_PLACE } from '@/lib/delivery-places'
import { normalizePhone } from '@/lib/form-input'
import { canOrder, formatNPR } from '@/lib/product-types'
import { openWhatsApp } from '@/lib/open-whatsapp'
import { countOnSite } from '@/lib/site-count'
import { siteConfig } from '@/lib/site-config'

type Result = { orderNumber: string | null; subtotal: number; deliveryCharge: number | null; received: boolean; whatsappLink: string; phone: string }

const DETAILS_KEY = 'medglow-checkout-details'

export default function CheckoutDrawer({ lines, onQuantity, onClose, onOrdered }: { lines: CartLine[]; onQuantity: (id: string, quantity: number) => void; onClose: () => void; onOrdered: () => void }) {
  const [details, setDetails] = useState({ name: '', phone: '', location: '', landmark: '', note: '', place: '' })
  const [website, setWebsite] = useState('')
  const [error, setError] = useState('')
  const [firstOrder, setFirstOrder] = useState({ link: '', number: '' }) // an order that was already placed
  const [byWhatsApp, setByWhatsApp] = useState(true) // the customer's choice before ordering
  const [chat, setChat] = useState<'' | 'opening' | 'open' | 'failed'>('') // WhatsApp, after the order
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const { loginOn, user, markSoldOut, setPrices } = useCart()
  const [inApp, setInApp] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const phoneInput = useRef<HTMLInputElement>(null)
  const askLogin = loginOn && !user
  const available = lines.filter((line) => canOrder(line.product))
  const subtotal = available.reduce((total, line) => total + (line.product.price || 0) * line.quantity, 0)

  const { places, delivery, failed: noPlaces, load: loadPlaces, setCharge } = useDelivery(!askLogin && lines.length > 0)
  const charge = chargeFor(delivery, details.place, subtotal)

  const saving = available.reduce((total, { product, quantity }) => total + (product.oldPrice ? product.oldPrice - (product.price || 0) : 0) * quantity, 0)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DETAILS_KEY) || 'null')
      if (saved && typeof saved === 'object') setDetails((value) => ({ ...value, ...saved, note: '' }))
    } catch { /* nothing saved */ }
    // A real dialog keeps the keyboard inside, closes with Escape and returns focus afterwards.
    if (!dialog.current?.open) dialog.current?.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [])

  useEffect(() => { setInApp(isInsideSocialApp()); countOnSite('checkout') }, [])
  // On a new phone or computer, the delivery details used last time come from the account.
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    try { if (localStorage.getItem(DETAILS_KEY)) return } catch { /* storage is off */ }
    let stopped = false
    fetch('/api/account/cache?part=delivery', { cache: 'no-store' }).then((response) => (response.ok ? response.json() : null)).then((data) => {
      const saved = data?.delivery
      if (!stopped && saved) setDetails((value) => ({ ...value, name: value.name || saved.name, phone: value.phone || saved.phone, location: value.location || saved.location, landmark: value.landmark || saved.landmark, place: value.place || saved.place || '' }))
    }).catch(() => { /* the customer types them */ })
    return () => { stopped = true }
  }, [userId])
  useEffect(() => { if (user?.name) setDetails((value) => (value.name ? value : { ...value, name: user.name })) }, [user])

  /** The team sees in Orders where this customer waits for an answer: on WhatsApp, or for a call. */
  function tagOrder(number: string | null, channel: 'whatsapp' | 'website') {
    setChat(channel === 'whatsapp' ? 'open' : '')
    if (number && user) fetch('/api/account/orders', { method: 'PATCH', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ number, channel }) }).catch(() => { /* then the team calls */ })
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(''); setFirstOrder({ link: '', number: '' })
    if (!normalizePhone(details.phone)) { setError('Enter a valid mobile number, for example 98XXXXXXXX.'); phoneInput.current?.focus(); return }
    if (!details.place) { setError('Choose your nearest delivery place from the list.'); document.getElementById('delivery-place')?.focus(); return }
    setBusy(true)
    const goChat = byWhatsApp && !isInsideSocialApp()
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...details, website, total: subtotal, delivery: charge, channel: goChat ? 'whatsapp' : 'website', items: available.map((line) => ({ id: line.product.id, slug: line.product.slug, quantity: line.quantity })) }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        if (response.status === 409 && typeof data.whatsappLink === 'string') setFirstOrder({ link: data.whatsappLink, number: data.orderNumber || '' })
        if (Array.isArray(data.soldOut)) markSoldOut(data.soldOut)
        if (Array.isArray(data.prices)) setPrices(data.prices)
        if (data.deliveryCharge !== undefined) setCharge(details.place, data.deliveryCharge)
        if (data.placeGone) loadPlaces()
        throw new Error(data.error || 'Could not place the order.')
      }
      const delivery = { name: details.name, phone: details.phone, location: details.location, landmark: details.landmark, place: details.place }
      let known = false
      try { known = localStorage.getItem(DETAILS_KEY) === JSON.stringify(delivery); localStorage.setItem(DETAILS_KEY, JSON.stringify(delivery)) } catch { /* storage is off */ }
      if (user && !known) fetch('/api/account/cache?part=delivery', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ value: delivery }) }).catch(() => { /* only a convenience */ })
      setResult({ ...data, phone: details.phone })
      // Only when nothing reached the team, the cart stays: the customer still has to send the order.
      if (data.received) onOrdered()
      // The order is in Orders already, with its tag, so the customer may leave now and never come back.
      // Only when WhatsApp does not open, the tag changes to website and the team calls.
      if (goChat) {
        let failed = false
        setChat('opening')
        openWhatsApp(data.whatsappLink, () => (failed ? tagOrder(data.orderNumber, 'whatsapp') : setChat('open')), () => { failed = true; tagOrder(data.orderNumber, 'website'); setChat('failed') })
      }
    } catch (problem) {
      // The browser reports a lost connection as a TypeError, in words that mean nothing to a customer.
      setError(problem instanceof TypeError ? 'No internet connection. Your order was not confirmed. Check your internet and press the button again.' : problem instanceof Error ? problem.message : 'Could not place the order.')
    } finally {
      setBusy(false)
    }
  }

  const summary = (
    <div className="border-t border-border bg-muted px-5 py-4">{charge !== null && <><p className="flex justify-between text-sm"><span>Products</span><span>{formatNPR(subtotal)}</span></p><p className="mb-1 flex justify-between text-sm"><span>Delivery</span><span>{charge ? formatNPR(charge) : 'Free'}</span></p></>}<p className="flex justify-between font-semibold"><span>Total</span><span>{formatNPR(subtotal + (charge ?? 0))}</span></p>{saving > 0 && <p className="mt-0.5 flex justify-between text-sm font-medium text-[#a81f26]"><span>Festival offer, already taken off</span><span>{formatNPR(saving)}</span></p>}{charge === null && <p className="mt-0.5 text-sm text-muted-foreground">{details.place ? 'Delivery charge is extra. We tell you by phone before we send anything.' : `Delivery charge is extra. Free from ${formatNPR(FREE_DELIVERY_FROM)}.`}</p>}</div>
  )

  return (
    <dialog ref={dialog} aria-labelledby="checkout-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }} className={`bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/40 ${result ? 'm-auto h-fit max-h-[92dvh] w-[calc(100%-2rem)] max-w-md rounded-3xl' : 'ml-auto mr-0 h-dvh max-h-none w-full max-w-xl'}`}>
      <div className={`flex flex-col ${result ? '' : 'min-h-full'}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-5 py-4">
          <h2 id="checkout-title" className="text-lg font-semibold">{!result ? 'Your order' : result.received ? 'Order created' : 'One last step'}</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="flex size-10 items-center justify-center rounded-full hover:bg-muted"><X className="size-5" /></button>
        </div>

        {result ? (
          <div className="space-y-4 p-5">
            {result.received
              ? <div role="status" className="space-y-3 text-center leading-relaxed"><span className="mx-auto flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground"><Check className="size-8" aria-hidden="true" /></span><p className="text-xl font-semibold">Your order has been created</p>{result.orderNumber && <p>Order number <strong>{result.orderNumber}</strong></p>}<p className="text-muted-foreground">{chat === 'opening' ? <>WhatsApp opens now. Press <strong>Send</strong> there, so that our team can answer you</> : chat === 'open' ? <>Press <strong>Send</strong> in WhatsApp, so that our team can answer you there</> : <>{chat === 'failed' && 'WhatsApp did not open. That is no problem. '}Our team calls you on <strong>{result.phone}</strong></>} to confirm {result.deliveryCharge === null ? 'the stock, the delivery charge' : 'the stock'} and how to pay.{user && <> We also send the order to <span className="inline-block max-w-full break-words">{user.email}</span>.</>}</p></div>
              : <p role="alert" className="note-error leading-relaxed">Our system does not answer right now, so <strong>your order has not reached us yet</strong>. Please send it on WhatsApp, or call us.</p>}
            <p className="text-center text-muted-foreground">{result.deliveryCharge === null ? <>Total: <strong className="text-foreground">{formatNPR(result.subtotal)}</strong> + delivery</> : <>Total with delivery: <strong className="text-foreground">{formatNPR(result.subtotal + result.deliveryCharge)}</strong></>}</p>
            <a href={result.whatsappLink} onClick={() => tagOrder(result.orderNumber, 'whatsapp')} target="_blank" rel="noopener noreferrer" className={`btn w-full ${result.received ? 'btn-outline' : 'btn-primary'}`}><WhatsAppIcon className="size-4" />{!result.received ? 'Send my order on WhatsApp' : chat === 'open' || chat === 'opening' ? 'Open WhatsApp again' : 'Open WhatsApp'}</a>
            {result.received && chat === 'open' && <button type="button" onClick={() => tagOrder(result.orderNumber, 'website')} className="btn btn-outline w-full">I cannot use WhatsApp, please call me</button>}
            <a href={`tel:${siteConfig.phone}`} className="btn btn-outline w-full"><Phone className="size-4" aria-hidden="true" />Call {siteConfig.phoneLabel}</a>
            {result.received && user && <p className="text-sm text-muted-foreground">You can see or cancel this order in <a href="/account" className="text-link">My account</a>.</p>}
          </div>
        ) : !lines.length ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <ShoppingBag className="size-10 text-primary" strokeWidth={1.5} aria-hidden="true" />
            <p className="font-semibold">Your cart is empty</p>
            <p className="text-sm text-muted-foreground">Add a product and it will show up here.</p>
            <button type="button" onClick={() => dialog.current?.close()} className="btn btn-primary mt-2">Keep shopping</button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-1 flex-col">
            <h3 className="px-5 pt-4 text-base font-semibold">Your products</h3>
            <ul className="divide-y divide-border px-5">
              {lines.map(({ product, quantity }) => (
                <li key={product.id} className="flex items-center gap-3 py-3.5">
                  {product.image ? <span className="size-14 shrink-0 overflow-hidden rounded-xl border border-border bg-white"><ProductPhoto product={product} alt="" size={56} className="size-full object-contain p-1" /></span> : <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary"><ShoppingBag className="size-5" aria-hidden="true" /></span>}
                  <div className="min-w-0 flex-1"><p className="line-clamp-2 text-sm font-medium">{product.name}</p>{canOrder(product) ? <p className="text-sm text-muted-foreground">{formatNPR((product.price || 0) * quantity)}</p> : <p className="text-sm font-medium text-destructive">Sold out now, not in this order</p>}</div>
                  {!canOrder(product) ? <button type="button" onClick={() => onQuantity(product.id, 0)} className="btn btn-outline btn-small">Remove<span className="sr-only"> {product.name}</span></button> : <div className="flex items-center rounded-full border border-border">
                    <button type="button" aria-label={`Fewer ${product.name}`} onClick={() => onQuantity(product.id, quantity - 1)} className="flex size-9 items-center justify-center rounded-full hover:bg-muted"><Minus className="size-4" /></button>
                    <span className="min-w-5 text-center text-sm font-medium" aria-live="polite">{quantity}</span>
                    <button type="button" aria-label={`More ${product.name}`} onClick={() => onQuantity(product.id, quantity + 1)} className="flex size-9 items-center justify-center rounded-full hover:bg-muted"><Plus className="size-4" /></button>
                  </div>}
                </li>
              ))}
            </ul>

            {askLogin ? (<>
              {summary}
              <div className="space-y-3 p-5">
                <h3 className="text-base font-semibold">Sign in to order</h3>
                {inApp ? <OpenInBrowser lines={lines} /> : <>
                  <p className="text-sm leading-relaxed text-muted-foreground">You need to sign in to place an order. Your cart stays as it is, and you come back here to finish.</p>
                  <GoogleButton checkout className="w-full" />
                </>}
              </div>
            </>) : <>
            <div role="group" aria-labelledby="deliver-title" className="space-y-4 border-t border-border p-5">
              <div><h3 id="deliver-title" className="text-base font-semibold">Where should we deliver?</h3>{user && <p className="mt-0.5 text-sm text-muted-foreground">Signed in as <span className="break-all">{user.email}</span></p>}</div>
              <label className="label">Full name<input required minLength={2} maxLength={80} autoComplete="name" value={details.name} onChange={(event) => setDetails({ ...details, name: event.target.value })} className="field" /></label>
              <label className="label">Mobile number<input ref={phoneInput} required inputMode="numeric" autoComplete="tel" placeholder="98XXXXXXXX" value={details.phone} onChange={(event) => setDetails({ ...details, phone: event.target.value })} className="field" /></label>
              <PlacePicker chargeOf={(code) => chargeFor(delivery, code, subtotal)} places={places} failed={noPlaces} value={details.place} onChange={(place) => { setDetails((value) => ({ ...value, place })); if (place) setError('') }} />
              {details.place && details.place !== OTHER_PLACE && <p className="text-sm leading-relaxed text-muted-foreground">Our delivery partner {DELIVERY_PARTNER} brings it to your door. If you ask them to keep the parcel, they charge {formatNPR(HOLD_CHARGE)} for every 7 days.</p>}
              <label className="label">Your address: area, tole and ward<input required minLength={3} maxLength={200} autoComplete="street-address" value={details.location} onChange={(event) => setDetails({ ...details, location: event.target.value })} className="field" /></label>
              <label className="label">Landmark (optional)<input maxLength={200} value={details.landmark} onChange={(event) => setDetails({ ...details, landmark: event.target.value })} className="field" /></label>
              <label className="label">Note (optional)<textarea maxLength={500} rows={2} value={details.note} onChange={(event) => setDetails({ ...details, note: event.target.value })} className="field" /></label>
              <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(event) => setWebsite(event.target.value)} className="hidden" name="website" />
            </div>
            <div className="border-t border-border p-5">
              <h3 className="mb-3 text-base font-semibold">How should we answer you?</h3>
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3.5 text-sm"><input type="checkbox" checked={byWhatsApp} onChange={(event) => setByWhatsApp(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" /><span><span className="font-semibold">Send my order on WhatsApp</span><span className="mt-0.5 block text-muted-foreground">{byWhatsApp ? 'We save your order first. Then WhatsApp opens with it already typed. Just press Send.' : 'Our team calls you on your mobile number instead.'}</span></span></label>
            </div>

            <div className="sticky bottom-0 mt-auto border-t border-border bg-card px-5 py-4">
              {/* Next to the button, so that it is always on the screen. */}
              {error && <div role="alert" className="note-error mb-4 max-h-48 overflow-y-auto"><p>{error}</p>{firstOrder.link && <a href={firstOrder.link} onClick={() => tagOrder(firstOrder.number, 'whatsapp')} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small mt-3"><WhatsAppIcon className="size-4" />Open my order on WhatsApp</a>}</div>}
              <p aria-live="polite" className="mb-3 flex items-start justify-between gap-3"><span className="text-sm text-muted-foreground"><span className="block font-semibold text-foreground">{charge === null ? 'Total without delivery' : 'Total'}</span>{charge ? `Products ${formatNPR(subtotal)} + delivery ${formatNPR(charge)}` : charge === 0 ? 'Delivery is free' : details.place ? 'We tell you the delivery charge by phone.' : 'Choose your delivery place to see its charge.'}{saving > 0 && <span className="block font-medium text-[#a81f26]">Festival offer, already taken off: {formatNPR(saving)}</span>}</span><strong className="shrink-0 text-lg">{formatNPR(subtotal + (charge ?? 0))}</strong></p>
              <button type="submit" disabled={busy || !available.length} className="btn btn-primary w-full"><ShoppingBag className="size-4" aria-hidden="true" />{busy ? 'Placing your order…' : byWhatsApp ? 'Place order on WhatsApp' : 'Place order'}</button>
              <p className="mt-2 text-center text-xs text-muted-foreground">You pay nothing now. We first confirm the stock with you.</p>
            </div>
            </>}
          </form>
        )}
      </div>
    </dialog>
  )
}
