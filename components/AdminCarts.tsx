'use client'

import { useCallback, useEffect, useState } from 'react'
import { Mail, Phone, RefreshCw, Trash2 } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText, whatsAppLink } from '@/lib/admin-client'
import { formatNPR } from '@/lib/product-types'

type Line = { slug: string; name: string; price: number | null; quantity: number; available: boolean }
export type SavedCart = { id: string; name: string; email: string; phone: string; team: boolean; orders: number; lastActive: string; lines: Line[]; total: number }

function ago(date: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60_000))
  if (minutes < 30) return 'May still be shopping'
  if (minutes < 60) return `${minutes} minutes ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`
  const days = Math.round(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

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
  const load = useCallback(() => adminFetch<{ carts: SavedCart[] }>('/api/admin/carts').then((data) => { setCarts(data.carts || []); setError('') }).catch((problem) => { setError(errorText(problem)); setCarts((value) => value || []) }), [])
  useEffect(() => { load() }, [load])

  async function remove(cart: SavedCart) {
    setBusyId(cart.id); setMessage('')
    let problem = ''
    try {
      await adminFetch('/api/admin/carts', { method: 'DELETE', body: { id: cart.id } })
      setMessage(`The cart of ${cart.name || cart.email || 'this customer'} was removed from this list. The customer still has the products, and the cart shows here again if they change it.`)
    } catch (failure) { problem = errorText(failure) }
    await load()
    if (problem) setError(problem)
    setBusyId('')
  }

  return (
    <>
      <AdminHeading title="Carts not ordered" text="Customers who signed in and added products, but did not order them yet.">
        <button type="button" onClick={load} className="btn btn-outline btn-small"><RefreshCw className="size-4" aria-hidden="true" />Refresh</button>
      </AdminHeading>
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      <p role="status" className={message ? 'mb-4 rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground' : 'sr-only'}>{message}</p>
      {!carts ? <p className="text-muted-foreground">Loading…</p> : !carts.length && !error ? <AdminEmpty>No one has products waiting in the cart right now.</AdminEmpty> : null}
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
              <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
                {!cart.team && cart.phone && <><a href={`${whatsAppLink(cart.phone)}${canRemind ? `?text=${encodeURIComponent(reminder(cart))}` : ''}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-small"><WhatsAppIcon className="size-4" />Remind on WhatsApp</a><a href={`tel:+${cart.phone}`} className="btn btn-outline btn-small"><Phone className="size-4" aria-hidden="true" />Call</a></>}
                {!cart.team && cart.email && <a href={`mailto:${encodeURIComponent(cart.email)}?subject=${encodeURIComponent('Your cart at MedGlow Pharmacy')}${canRemind ? `&body=${encodeURIComponent(reminder(cart).replace(/\n/g, '\r\n'))}` : ''}`} className="btn btn-outline btn-small"><Mail className="size-4" aria-hidden="true" />Email</a>}
                <button type="button" disabled={busyId === cart.id} onClick={() => remove(cart)} className="btn btn-outline btn-small text-red-800"><Trash2 className="size-4" aria-hidden="true" />Delete</button>
                {!cart.team && !cart.phone && <p className="text-sm text-muted-foreground">No phone number yet: it comes with the first order or camp booking.</p>}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
