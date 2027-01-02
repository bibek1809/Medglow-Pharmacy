'use client'

import { useState } from 'react'
import { Check, ExternalLink } from 'lucide-react'
import { NOT_IN_LIST, placeName, splitLocation, type Place } from '@/lib/delivery-places'
import { courierLink, doneSteps, moneyOf, ORDER_TICKS, STEP_NAMES, tickOf, type OrderTick, type Payment, type StepEntry } from '@/lib/order-steps'
import { formatNPR } from '@/lib/product-types'

const when = (at: string) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** Every step of an order with the person who did it, so that everybody sees how far it is. */
export default function OrderSteps({ status, history }: { status: string; history?: StepEntry[] }) {
  const steps = doneSteps(history, status), cancelled = status === 'cancelled' && history?.findLast((entry) => entry.status === 'cancelled')
  return (
    <ol aria-label="Steps of this order" className="mt-4 grid gap-x-4 gap-y-2.5 rounded-xl bg-muted p-3.5 text-sm xl:grid-cols-2">
      {steps.map(({ step, done, entry }) => (
        <li key={step} className={`flex items-start gap-2 ${done ? '' : 'text-muted-foreground'}`}>
          <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border ${done ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card'}`}>{done && <Check className="size-3.5" aria-hidden="true" />}</span>
          <span className="min-w-0"><span className={done ? 'font-medium' : ''}>{step === 'received' ? 'Order came in' : STEP_NAMES[step]}</span><span className="sr-only">{done ? ', done' : ', still to do'}</span>
            {done && entry && <span className="block break-words text-xs text-muted-foreground">{step === 'received' ? '' : `${entry.name || entry.by || ''}, `}{when(entry.at)}</span>}</span>
        </li>
      ))}
      {cancelled && <li className="font-medium text-red-800">Cancelled<span className="block text-xs font-normal">{cancelled.by === 'customer' ? 'Customer' : cancelled.name || cancelled.by}, {when(cancelled.at)}</span></li>}
    </ol>
  )
}

/** Medipro and Nepal Can Move: two boxes that somebody ticks when it is done, in any order. They never stop the next step. */
export function OrderTicks({ history, courierId, disabled, onTick }: { history?: StepEntry[]; courierId?: string | null; disabled: boolean; onTick: (tick: OrderTick, on: boolean) => void }) {
  const number = /^\d+$/.test(courierId || '') ? courierId! : ''
  return (
    <div className="mt-3 grid gap-2 text-sm xl:grid-cols-2">{ORDER_TICKS.map((tick) => {
      const entry = tickOf(history, tick)
      return <div key={tick} className={`rounded-xl border p-3 ${entry ? 'border-primary bg-secondary' : 'border-border'}`}>
        <label className="flex cursor-pointer items-start gap-2.5"><input type="checkbox" checked={!!entry} disabled={disabled} onChange={(event) => onTick(tick, event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" /><span className="min-w-0"><span className="font-medium">{STEP_NAMES[tick]}</span>{entry && <span className="block break-words text-xs text-muted-foreground">{entry.name || entry.by || ''}, {when(entry.at)}</span>}</span></label>
        {tick === 'courier' && number && <a href={courierLink(number)} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center gap-1.5 break-all pl-7 font-medium text-primary underline underline-offset-4">Open {number} at NCM<ExternalLink className="size-4 shrink-0" aria-hidden="true" /></a>}
      </div>
    })}</div>
  )
}

type Order = { order_number: string; location: string; subtotal: number; delivery_charge?: number | null; courier_id?: string | null; payments?: Payment[] | null }
/** Sends an order to Nepal Can Move, or keeps the number of an order that somebody entered in their portal. */
export function CourierEntry({ order, places, ready, busy, onAct, onClose }: { order: Order; places: Place[]; ready: boolean; busy: boolean; onAct: (body: Record<string, unknown>, done: string) => void; onClose: () => void }) {
  const { place } = splitLocation(order.location), { total, paid, due } = moneyOf(order)
  const [branch, setBranch] = useState(() => { const fits = places.filter((item) => placeName(item) === place); return fits.length === 1 ? fits[0][1] : '' })
  const [cod, setCod] = useState(String(Math.ceil(due))), [instruction, setInstruction] = useState(''), [number, setNumber] = useState('')
  const unsure = order.courier_id === 'check' || order.courier_id === 'sending', has = /^\d+$/.test(order.courier_id || ''), known = places.find((item) => item[1].toLowerCase() === branch.trim().toLowerCase())
  return (
    <div className="mt-4 rounded-xl border border-primary p-4 text-sm print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold">Nepal Can Move</h3><a href="https://portal.nepalcanmove.com" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-primary underline underline-offset-4">Open their portal<ExternalLink className="size-4" aria-hidden="true" /></a></div>
      {unsure ? <div role="alert" className="note-error mt-2"><p>It is not clear if this order arrived. Look in their portal for the reference {order.order_number}. If it is there, write its number below.</p><button type="button" disabled={busy} onClick={() => onAct({ action: 'courier-again' }, 'You can send the order again now.')} className="btn btn-outline btn-small mt-3">It is not there</button></div>
        : has ? <p className="mt-1 text-muted-foreground">The number is {order.courier_id}. Write the right one here if it is wrong.</p>
        : ready ? <form onSubmit={(event) => { event.preventDefault(); onAct({ action: 'courier', branch, cod: Number(cod), instruction }, `Order ${order.order_number} is entered in Nepal Can Move.`) }} className="mt-2 grid gap-3 sm:grid-cols-2">
          <label className="label">Their branch<input required list="ncm-branches" value={branch} onChange={(event) => setBranch(event.target.value)} className="field" />{place === NOT_IN_LIST ? <span className="text-xs text-red-800">The customer’s place is not in the list. Ask the customer first.</span> : branch && !known ? <span className="text-xs text-red-800">Choose a branch from the list.</span> : known && <span className="text-xs text-muted-foreground">{known[3]}</span>}</label>
          <label className="label">Money to collect from the customer<input required type="number" inputMode="numeric" min={0} step={1} value={cod} onChange={(event) => setCod(event.target.value)} className="field" /><span className="text-xs text-muted-foreground">{paid > 0 ? `${formatNPR(paid)} of ${formatNPR(total)} is paid already, so ${due ? `${formatNPR(due)} is left` : 'nothing is left'}.` : `${formatNPR(total)} with delivery.`}{order.delivery_charge == null ? ' The delivery charge is missing: add it here.' : ''}</span></label>
          <label className="label sm:col-span-2">Message for the courier (optional)<input maxLength={200} value={instruction} onChange={(event) => setInstruction(event.target.value)} className="field" /></label>
          <div className="sm:col-span-2"><button type="submit" disabled={busy || !known} className="btn btn-primary btn-small">{busy ? 'Sending…' : 'Send to Nepal Can Move'}</button></div>
        </form> : <p className="mt-1 text-muted-foreground">Enter the order in their portal. Then write the number that you get there.</p>}
      <form onSubmit={(event) => { event.preventDefault(); onAct({ action: 'courier-number', number }, `Order ${order.order_number} has the Nepal Can Move number ${number}.`) }} className="mt-4 flex flex-wrap items-end gap-2 border-t border-border pt-3">
        <label className="label min-w-0 flex-1">{ready && !unsure && !has ? 'Entered in their portal already? Their order number' : 'Their order number'}<input required inputMode="numeric" pattern="[0-9]{1,12}" value={number} onChange={(event) => setNumber(event.target.value.trim())} className="field" /></label>
        <button type="submit" disabled={busy} className="btn btn-outline btn-small mb-0.5">Save number</button>
      </form>
      <datalist id="ncm-branches">{places.map((item) => <option key={item[0]} value={item[1]}>{item[3]}</option>)}</datalist>
      <button type="button" onClick={onClose} className="btn btn-outline btn-small mt-3">Close</button>
    </div>
  )
}
