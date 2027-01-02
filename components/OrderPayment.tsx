'use client'

import { useState } from 'react'
import { moneyOf, PAY_METHODS, type Payment, type PayMethod } from '@/lib/order-steps'
import { formatNPR } from '@/lib/product-types'

type Order = { order_number: string; status: string; subtotal: number; delivery_charge?: number | null; payments?: Payment[] | null; created_at: string }
const when = (at: string) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const COLOUR = { due: 'bg-amber-100 text-amber-950', part: 'bg-sky-100 text-sky-950', paid: 'bg-emerald-100 text-emerald-950' }

/** "Payment due", "Part paid" or "Paid", with the money that is still to come. */
export function PaymentTag({ order }: { order: Order }) {
  const { due, state } = moneyOf(order)
  return <span className={`rounded-full px-3 py-1 text-sm font-medium ${COLOUR[state]}`}>{state === 'paid' ? 'Paid' : state === 'part' ? `Part paid, ${formatNPR(due)} due` : 'Payment due'}</span>
}

/** Writes down what the customer paid: everything, only the delivery charge, or another amount. Only an admin can take a payment away. */
export default function OrderPayment({ order, admin, busy, onAct }: { order: Order; admin: boolean; busy: boolean; onAct: (body: Record<string, unknown>, done: string) => void }) {
  const { total, paid, due, state } = moneyOf(order), payments = order.payments || []
  const charge = Number(order.delivery_charge ?? 0), mayCharge = charge > 0 && paid === 0 && charge < total
  const [open, setOpen] = useState(false), [asked, setAsked] = useState(false)
  const [kind, setKind] = useState<'all' | 'delivery' | 'other'>('all')
  const [other, setOther] = useState(''), [method, setMethod] = useState<PayMethod | ''>('')
  const chosen = kind === 'delivery' && !mayCharge ? 'all' : kind, amount = chosen === 'all' ? Math.ceil(due) : chosen === 'delivery' ? charge : Number(other)
  return (
    <div className="mt-4 rounded-xl border border-border p-3.5 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p><b>Payment</b> <span className="text-muted-foreground">· paid {formatNPR(paid)} of {formatNPR(total)}{due > 0 && paid > 0 && <>, <b className="text-foreground">{formatNPR(due)} still due</b></>}{order.delivery_charge == null && ', without delivery'}</span></p>
        {state !== 'paid' && !open && <button type="button" disabled={busy} onClick={() => { setOpen(true); setKind('all'); setMethod(''); setOther('') }} className="btn btn-outline btn-small print:hidden">Payment received</button>}
      </div>
      {payments.length > 0 && <ul className="mt-2 space-y-1">{payments.map((payment) => <li key={payment.at} className="break-words">{formatNPR(Number(payment.amount))} · {PAY_METHODS[payment.method] || payment.method} <span className="text-muted-foreground">· {payment.name || payment.by}, {when(payment.at)}</span></li>)}</ul>}
      {open && state !== 'paid' && <form onSubmit={(event) => { event.preventDefault(); if (method) { onAct({ action: 'pay', amount, method }, `Order ${order.order_number}: ${formatNPR(amount)} is written down as paid.`); setOpen(false) } }} className="mt-3 border-t border-border pt-3 print:hidden">
        <fieldset><legend className="font-medium">What did the customer pay?</legend><div className="mt-2 flex flex-wrap gap-2">
          <button type="button" aria-pressed={chosen === 'all'} onClick={() => setKind('all')} className="chip">{paid > 0 ? 'The rest' : 'Everything'}, {formatNPR(Math.ceil(due))}</button>
          {mayCharge && <button type="button" aria-pressed={chosen === 'delivery'} onClick={() => setKind('delivery')} className="chip">Only delivery, {formatNPR(charge)}</button>}
          <button type="button" aria-pressed={chosen === 'other'} onClick={() => setKind('other')} className="chip">Another amount</button></div></fieldset>
        {chosen === 'other' && <label className="label mt-3 max-w-52">Amount in rupees<input required type="number" inputMode="numeric" min={1} max={Math.ceil(due)} step={1} value={other} onChange={(event) => setOther(event.target.value)} className="field" /></label>}
        <fieldset className="mt-3"><legend className="font-medium">How?</legend><div className="mt-2 flex flex-wrap gap-2">{(Object.keys(PAY_METHODS) as PayMethod[]).map((way) => <button key={way} type="button" aria-pressed={method === way} onClick={() => setMethod(way)} className="chip">{PAY_METHODS[way]}</button>)}</div></fieldset>
        {chosen !== 'all' && amount > 0 && amount < due && <p className="mt-3 text-muted-foreground">{formatNPR(due - amount)} stays due. The customer pays it on delivery.</p>}
        <div className="mt-3 flex flex-wrap gap-2"><button type="submit" disabled={busy || !method || !(amount > 0)} className="btn btn-primary btn-small">Save payment</button><button type="button" onClick={() => setOpen(false)} className="btn btn-outline btn-small">Cancel</button></div>
      </form>}
      {admin && payments.length > 0 && (asked
        ? <p className="mt-2 flex flex-wrap items-center gap-2 print:hidden">Take away the last payment of {formatNPR(Number(payments.at(-1)!.amount))}?<button type="button" disabled={busy} onClick={() => { setAsked(false); onAct({ action: 'pay-undo', at: payments.at(-1)!.at }, `Order ${order.order_number}: the last payment is taken away.`) }} className="btn btn-danger btn-small">Yes, take it away</button><button type="button" onClick={() => setAsked(false)} className="btn btn-outline btn-small">Keep</button></p>
        : <button type="button" onClick={() => setAsked(true)} className="mt-1 min-h-11 text-primary underline underline-offset-4 print:hidden">The last payment is wrong</button>)}
    </div>
  )
}
