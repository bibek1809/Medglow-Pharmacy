'use client'

import { useState, type FormEvent } from 'react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { StatusTag, useStaff } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { addDays, HALVES, showDates, showDays, type Half } from '@/lib/staff-types'

export default function StaffLeave() {
  const { me, error: loadError, reload } = useStaff()
  const [half, setHalf] = useState<Half>('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [reason, setReason] = useState('')
  const [collected, setCollected] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [askId, setAskId] = useState('')
  if (!me?.employee) return loadError || me ? null : <p className="text-muted-foreground">Loading…</p>
  const last = half ? start : end || start

  async function run(method: 'POST' | 'PATCH', body: unknown, done: (data: { mailed?: boolean; days?: number }) => string) {
    setBusy(true); setError(''); setMessage('')
    try {
      const data = await adminFetch<{ mailed?: boolean; days?: number }>('/api/staff/leave', { method, body })
      setMessage(done(data)); await reload()
      return true
    } catch (problem) { setError(errorText(problem)); return false } finally { setBusy(false); setAskId('') }
  }
  async function send(event: FormEvent) {
    event.preventDefault()
    if (await run('POST', { half, start, end: last, reason, collected: collected && me!.collected.left > 0 }, ({ mailed, days }) => `Your request for ${showDays(days || 0)} is sent. ${mailed ? 'The people who answer it got an email.' : 'The email could not be sent, so please also tell your head. The request is on their Approvals page.'}`)) { setStart(''); setEnd(''); setReason(''); setHalf(''); setCollected(false) }
  }
  return (
    <>
      <AdminHeading title="Leave" text="Ask here. Your head or the super admin answers." />
      <form onSubmit={send} className="panel">
        <h2 className="text-lg font-semibold">Ask for leave</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="label">Full or half day<select value={half} onChange={(event) => setHalf(event.target.value as Half)} className="field">{Object.entries(HALVES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="label">{half ? 'Day' : 'First day'}<input required type="date" min={addDays(me.today, -30)} max={me.months.end} value={start} onChange={(event) => { setStart(event.target.value); if (end && end < event.target.value) setEnd('') }} className="field" /></label>
          {!half && <label className="label">Last day<input type="date" min={start || addDays(me.today, -30)} max={me.months.end} value={end || start} onChange={(event) => setEnd(event.target.value)} className="field" /></label>}
          <label className="label sm:col-span-2">Reason<textarea required minLength={3} maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className="field" /></label>
        </div>
        {me.collected.left > 0 && <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4 text-sm"><input type="checkbox" checked={collected} onChange={(event) => setCollected(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" /><span><span className="block font-medium">Use my collected days off</span><span className="text-muted-foreground">You have {showDays(me.collected.left)}. You can use several together.</span></span></label>}
        <div className="mt-4 flex flex-wrap items-center gap-4"><button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Sending…' : 'Send request'}</button><p className="text-sm text-muted-foreground">Your day off and public holidays are not counted as leave.</p></div>
        {message && <p role="status" className="note-ok mt-4">{message}</p>}
        {error && <p role="alert" className="note-error mt-4">{error}</p>}
      </form>
      {!me.employee.part_time && <section className="panel mt-4"><h2 className="text-lg font-semibold">Collected days off</h2><dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">{([['To use', me.collected.left], ['Collected', me.collected.saved], ['Used', me.collected.used], ['Waiting for an answer', me.collected.waiting]] as const).map(([label, count]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tabular-nums">{Number(count)}</dd></div>)}</dl><p className="mt-3 text-sm text-muted-foreground">When you work on your weekly day off, or a week has no day off for you, one day is saved here after the week is over.</p></section>}
      <h2 className="mb-3 mt-8 text-lg font-semibold">My requests</h2>
      {!me.leave.requests.length && <AdminEmpty>No requests from last month to next month.</AdminEmpty>}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {me.leave.requests.map((leave) => <li key={leave.id} className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><p className="font-medium">{showDates(leave.start_date, leave.end_date)}</p><p className="text-sm text-muted-foreground">{leave.nepali}</p><p className="mt-1 text-sm">{leave.half ? HALVES[leave.half] : showDays(leave.days)}{leave.kind === 'collected' && ', collected days'} · <span className="break-words">{leave.reason}</span></p>
              {leave.decided_by && leave.status !== 'cancelled' && <p className="mt-1 break-words text-sm text-muted-foreground">Answered by {leave.decided_by}{leave.decision_note && `: ${leave.decision_note}`}</p>}</div>
            <div className="flex items-center gap-2"><StatusTag status={leave.status} />{(leave.status === 'waiting' || (leave.status === 'approved' && leave.start_date > me.today)) && askId !== leave.id && <button type="button" onClick={() => setAskId(leave.id)} className="btn btn-outline btn-small">Cancel</button>}</div>
          </div>
          {askId === leave.id && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><p className="font-medium">Cancel this leave?</p><button type="button" disabled={busy} onClick={() => run('PATCH', { id: leave.id, action: 'cancel' }, () => 'The leave is cancelled.')} className="btn btn-danger btn-small">Yes, cancel it</button><button type="button" onClick={() => setAskId('')} className="btn btn-outline btn-small">Keep</button></div>}
        </li>)}
      </ul>
    </>
  )
}
