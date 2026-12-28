'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mail, Phone, RefreshCw, Trash2, Undo2 } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText, whatsAppLink } from '@/lib/admin-client'
import { formatNPR } from '@/lib/product-types'

type Line = { slug: string; name: string; price: number | null; quantity: number; available: boolean }
export type SavedCart = { id: string; name: string; email: string; phone: string; team: boolean; orders: number; lastActive: string; deletedAt: string | null; lines: Line[]; total: number }

function ago(date: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60_000))
  if (minutes < 30) return 'May still be shopping'
  if (minutes < 60) return `${minutes} minutes ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.round(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

const day = (date: string, add = 0) => new Date(Date.parse(date) + add * 86_400_000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

function reminder(cart: SavedCart) {
  const lines = cart.lines.filter((line) => line.available)
  return [
    `Namaste${cart.name ? ` ${cart.name.split(' ')[0]}` : ''}, this is MedGlow Pharmacy. You still have products in your cart on our website:`,
    ...lines.slice(0, 8).map((line) => `• ${line.name} × ${line.quantity}`),
    ...(lines.length > 8 ? [`and ${lines.length - 8} more`] : []),
    '',
    'Would you like to order them, or do you have a question? We are happy to help.',
  ].join('\n')
}

export default function AdminCarts() {
  const [carts, setCarts] = useState<SavedCart[] | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busyId, setBusyId] = useState('')
  const [deleted, setDeleted] = useState(false) // which list is open
  const [askId, setAskId] = useState('') // the cart that is about to be deleted forever
  const asked = useRef(0) // only the newest answer counts when someone switches quickly
  const load = useCallback(() => {
    const turn = ++asked.current
    return adminFetch<{ carts: SavedCart[] }>(`/api/admin/carts${deleted ? '?status=deleted' : ''}`)
      .then((data) => { if (turn === asked.current) { setCarts(data.carts || []); setError('') } })
      .catch((problem) => { if (turn === asked.current) { setError(errorText(problem)); setCarts((value) => value || []) } })
  }, [deleted])
  useEffect(() => { load() }, [load])
  const show = (next: boolean) => { if (next === deleted) return; setCarts(null); setMessage(''); setAskId(''); setDeleted(next) }

  async function act(cart: SavedCart, method: 'DELETE' | 'PATCH', done: string, forever = false) {
    setBusyId(cart.id); setMessage('')
    let problem = ''
    try {
      await adminFetch('/api/admin/carts', { method, body: { id: cart.id, forever } })
      setMessage(`The cart of ${cart.name || cart.email || 'this customer'} ${done}`)
    } catch (failure) { problem = errorText(failure) }
    await load()
    if (problem) setError(problem)
    setBusyId(''); setAskId('')
  }

  return (
    <>
      <AdminHeading title="Carts not ordered" text={deleted ? 'Carts stay here for 7 days. Then they are deleted forever by themselves. The customer always keeps the products in their own cart.' : 'Customers who signed in and added products, but did not order them yet.'}>
        <button type="button" onClick={load} className="btn btn-outline btn-small"><RefreshCw className="size-4" aria-hidden="true" />Refresh</button>
      </AdminHeading>
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      <p role="status" className={message ? 'mb-4 rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground' : 'sr-only'}>{message}</p>
      <div className="mb-5 flex flex-wrap gap-2 print:hidden"><button type="button" aria-pressed={!deleted} onClick={() => show(false)} className="chip">Not ordered</button><button type="button" aria-pressed={deleted} onClick={() => show(true)} className="chip"><Trash2 className="size-4" aria-hidden="true" />Deleted</button></div>
      {!carts ? <p className="text-muted-foreground">Loading…</p> : !carts.length && !error ? <AdminEmpty>{deleted ? 'No deleted carts.' : 'No one has products waiting in the cart right now.'}</AdminEmpty> : null}
      <ul className="space-y-4">
        {(carts || []).map((cart) => {
          const canRemind = cart.lines.some((line) => line.available)
          return (
            <li key={cart.id} className="panel">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><h2 className="text-lg font-semibold">{cart.name || 'Customer without a name'}{cart.team && <span className="ml-2 rounded-full bg-muted px-2.5 py-1 text-xs font-medium">Your team</span>}</h2><p className="break-words text-sm text-muted-foreground">{[cart.email, cart.phone && `+${cart.phone}`].filter(Boolean).join(' · ')}</p></div>
                <div className="text-sm sm:text-right"><p className="font-medium">{ago(cart.lastActive)}</p><p className="text-muted-foreground">{cart.orders ? `Ordered ${cart.orders} time${cart.orders === 1 ? '' : 's'} before` : 'Never ordered'}</p></div>
              </div>
              <ul className="mt-4 space-y-1.5 text-sm">
                {cart.lines.map((line, index) => <li key={index} className="flex justify-between gap-4"><span>{line.quantity} × {line.slug ? <a href={`/products/${line.slug}`} target="_blank" rel="noopener" className="hover:underline">{line.name}</a> : line.name}</span><span className="shrink-0 text-muted-foreground">{line.available ? formatNPR((line.price || 0) * line.quantity) : 'Not available now'}</span></li>)}
                <li className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold"><span>Total</span><span>{formatNPR(cart.total)}</span></li>
              </ul>
              {deleted && cart.deletedAt && <p className="mt-4 text-sm text-muted-foreground">Moved to Deleted on {day(cart.deletedAt)}. It will be deleted forever on {day(cart.deletedAt, 7)}.</p>}
              {askId === cart.id && <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-950">
                <p className="font-medium">Delete this cart forever? You cannot get it back. The customer keeps the products, and the cart shows again only if they change it.</p>
                <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busyId === cart.id} onClick={() => act(cart, 'DELETE', 'was deleted forever.', true)} className="btn btn-small bg-red-700 text-white hover:bg-red-800">Yes, delete forever</button><button type="button" disabled={busyId === cart.id} onClick={() => setAskId('')} className="btn btn-outline btn-small">Keep it</button></div>
              </div>}
              <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
                {!cart.team && cart.phone && <><a href={`${whatsAppLink(cart.phone)}${canRemind ? `?text=${encodeURIComponent(reminder(cart))}` : ''}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-small"><WhatsAppIcon className="size-4" />Remind on WhatsApp</a><a href={`tel:+${cart.phone}`} className="btn btn-outline btn-small"><Phone className="size-4" aria-hidden="true" />Call</a></>}
                {!cart.team && cart.email && <a href={`mailto:${encodeURIComponent(cart.email)}?subject=${encodeURIComponent('Your cart at MedGlow Pharmacy')}${canRemind ? `&body=${encodeURIComponent(reminder(cart).replace(/\n/g, '\r\n'))}` : ''}`} className="btn btn-outline btn-small"><Mail className="size-4" aria-hidden="true" />Email</a>}
                {deleted
                  ? <><button data-edit type="button" disabled={busyId === cart.id} onClick={() => act(cart, 'PATCH', 'is back in the list.')} className="btn btn-outline btn-small"><Undo2 className="size-4" aria-hidden="true" />Bring back</button>{askId !== cart.id && <button data-edit type="button" disabled={busyId === cart.id} onClick={() => setAskId(cart.id)} className="btn btn-outline btn-small text-red-800"><Trash2 className="size-4" aria-hidden="true" />Delete forever</button>}</>
                  : <button data-edit type="button" disabled={busyId === cart.id} onClick={() => act(cart, 'DELETE', 'was moved to Deleted. You can bring it back from there.')} className="btn btn-outline btn-small text-red-800"><Trash2 className="size-4" aria-hidden="true" />Delete</button>}
                {!deleted && !cart.team && !cart.phone && <p className="text-sm text-muted-foreground">No phone number yet: it comes with the first order or camp booking.</p>}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
