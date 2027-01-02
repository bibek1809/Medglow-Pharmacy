'use client'

import { useState, type FormEvent } from 'react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { StatusTag, useStaff } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { addDays, eachDay, HALVES, np, showDates, showDay, showDays, type Half } from '@/lib/staff-types'

/** A list of days in the Nepali calendar: the calendar of the phone only knows English dates. Coming days first. */
function DayChoice({ value, from, to, today, required, onChange }: { value: string; from: string; to: string; today: string; required?: boolean; onChange: (day: string) => void }) {
  const days = eachDay(from, to), past = days.filter((day) => day < today)
  const list = (some: string[]) => some.map((day) => <option key={day} value={day}>{showDay(day)}</option>)
  return <select required={required} value={value} onChange={(event) => onChange(event.target.value)} className="field"><option value="">दिन छान्नुहोस्</option><optgroup label="आज र आउने दिन">{list(days.filter((day) => day >= today))}</optgroup>{past.length > 0 && <optgroup label="बितेका दिन">{list(past.reverse())}</optgroup>}</select>
}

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
  if (!me?.employee) return loadError || me ? null : <p className="text-muted-foreground">खुल्दैछ…</p>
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
    if (await run('POST', { half, start, end: last, reason, collected: collected && me!.collected.left > 0 }, ({ mailed, days }) => `${showDays(days || 0)}को छुट्टी मागियो। ${mailed ? 'स्वीकृत गर्ने व्यक्तिलाई इमेल गयो।' : 'इमेल पठाउन सकिएन, कृपया हेडलाई पनि भन्नुहोस्। यो अनुरोध उहाँको स्वीकृति पृष्ठमा छ।'}`)) { setStart(''); setEnd(''); setReason(''); setHalf(''); setCollected(false) }
  }
  return (
    <>
      <AdminHeading title="छुट्टी" text="यहाँ माग्नुहोस्। हेड वा सुपर एडमिनले जवाफ दिनुहुन्छ।" />
      <form onSubmit={send} className="panel">
        <h2 className="text-lg font-semibold">छुट्टी माग्नुहोस्</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="label">पूरा वा आधा दिन<select value={half} onChange={(event) => setHalf(event.target.value as Half)} className="field">{Object.entries(HALVES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="label">{half ? 'दिन' : 'पहिलो दिन'}<DayChoice required today={me.today} from={addDays(me.today, -30)} to={me.months.end} value={start} onChange={(day) => { setStart(day); if (end && end < day) setEnd('') }} /></label>
          {!half && <label className="label">अन्तिम दिन<DayChoice today={me.today} from={start || addDays(me.today, -30)} to={me.months.end} value={end || start} onChange={setEnd} /></label>}
          <label className="label sm:col-span-2">कारण<textarea required minLength={3} maxLength={500} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} className="field" /></label>
        </div>
        {me.collected.left > 0 && <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-border p-4 text-sm"><input type="checkbox" checked={collected} onChange={(event) => setCollected(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" /><span><span className="block font-medium">मेरो जम्मा भएको बिदा प्रयोग गर्ने</span><span className="text-muted-foreground">तपाईंसँग {showDays(me.collected.left)} छ। धेरै दिन सँगै लिन सकिन्छ।</span></span></label>}
        <div className="mt-4 flex flex-wrap items-center gap-4"><button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'पठाउँदैछ…' : 'अनुरोध पठाउनुहोस्'}</button><p className="text-sm text-muted-foreground">साप्ताहिक बिदा र सार्वजनिक बिदा छुट्टीमा गनिँदैन।</p></div>
        {message && <p role="status" className="note-ok mt-4">{message}</p>}
        {error && <p role="alert" className="note-error mt-4">{error}</p>}
      </form>
      {!me.employee.part_time && <section className="panel mt-4"><h2 className="text-lg font-semibold">जम्मा भएको बिदा</h2><dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">{([['लिन बाँकी', me.collected.left], ['जम्मा भएको', me.collected.saved], ['लिइसकेको', me.collected.used], ['जवाफको पर्खाइमा', me.collected.waiting]] as const).map(([label, count]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="text-lg font-semibold tabular-nums">{np(Number(count))}</dd></div>)}</dl><p className="mt-3 text-sm text-muted-foreground">साप्ताहिक बिदामा काम गरे, वा कुनै हप्ता बिदा नपाए, हप्ता सकिएपछि एक दिन यहाँ जम्मा हुन्छ।</p></section>}
      <h2 className="mb-3 mt-8 text-lg font-semibold">मेरा अनुरोध</h2>
      {!me.leave.requests.length && <AdminEmpty>अघिल्लो महिनादेखि अर्को महिनासम्म कुनै अनुरोध छैन।</AdminEmpty>}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {me.leave.requests.map((leave) => <li key={leave.id} className="p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0"><p className="font-medium">{showDates(leave.start_date, leave.end_date)}</p><p className="mt-1 text-sm">{leave.half ? HALVES[leave.half] : showDays(leave.days)}{leave.kind === 'collected' && ', जम्मा भएको बिदाबाट'} · <span className="break-words">{leave.reason}</span></p>
              {leave.decided_by && leave.status !== 'cancelled' && <p className="mt-1 break-words text-sm text-muted-foreground">जवाफ दिने: {leave.decided_by}{leave.decision_note && `: ${leave.decision_note}`}</p>}</div>
            <div className="flex items-center gap-2"><StatusTag status={leave.status} />{(leave.status === 'waiting' || (leave.status === 'approved' && leave.start_date > me.today)) && askId !== leave.id && <button type="button" onClick={() => setAskId(leave.id)} className="btn btn-outline btn-small">रद्द गर्नुहोस्</button>}</div>
          </div>
          {askId === leave.id && <div className="mt-3 flex flex-wrap items-center gap-2 text-sm"><p className="font-medium">यो छुट्टी रद्द गर्ने?</p><button type="button" disabled={busy} onClick={() => run('PATCH', { id: leave.id, action: 'cancel' }, () => 'छुट्टी रद्द भयो।')} className="btn btn-danger btn-small">हो, रद्द गर्नुहोस्</button><button type="button" onClick={() => setAskId('')} className="btn btn-outline btn-small">राख्नुहोस्</button></div>}
        </li>)}
      </ul>
    </>
  )
}
