'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { DayList, WorkNumbers, type Day } from '@/components/StaffAttendance'
import { MonthPicker } from '@/components/StaffShell'
import { adminFetch, csvCell, downloadCsv, errorText } from '@/lib/admin-client'
import { np, showMinutes, timeInput, type Period, type WorkSummary } from '@/lib/staff-types'

type Person = { id: string; name: string; jobTitle: string; summary: WorkSummary }
type Data = { today: string; periods: Period[]; period: string; people: Person[]; days: Day[]; canCorrect: boolean }

export default function AdminAttendance() {
  const [data, setData] = useState<Data | null>(null)
  const [month, setMonth] = useState('')
  const [openId, setOpenId] = useState('')
  const [form, setForm] = useState({ day: '', check_in: '', check_out: '' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const load = useCallback(() => adminFetch<Data>(`/api/admin/staff/attendance?month=${month}&employee=${openId}`).then((answer) => { setData(answer); setError('') }).catch((problem) => setError(errorText(problem))), [month, openId])
  useEffect(() => { load() }, [load])
  const person = data?.people.find((row) => row.id === openId)

  async function correct(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    try { await adminFetch('/api/admin/staff/attendance', { method: 'PUT', body: { employee_id: openId, ...form } }); await load(); setMessage('समय सेभ भयो।'); setForm({ day: '', check_in: '', check_out: '' }) } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }
  function download() {
    if (!data) return
    const rows = data.people.map(({ name, summary: work }) => [name, work.present, work.leave, work.absent, work.late, work.notCheckedOut, (work.minutes / 60).toFixed(2), (work.overtimeMinutes / 60).toFixed(2)])
    downloadCsv(`medglow-attendance-${data.period}.csv`, [['Name', 'Days worked', 'Leave', 'Absent', 'Late', 'No check-out', 'Hours', 'Overtime hours'], ...rows].map((row) => row.map(csvCell).join(',')))
  }
  return (
    <>
      <AdminHeading title="हाजिरी" text={person ? person.name : 'एक महिनाको सबैको हाजिरी। दिन हेर्न नाम थिच्नुहोस्।'}>
        {data && <MonthPicker periods={data.periods} value={data.period} onChange={setMonth} />}
        {data && !openId && <button type="button" onClick={download} className="btn btn-outline self-end"><Download className="size-4" aria-hidden="true" />Excel सूची</button>}
        {openId && <button type="button" onClick={() => { setOpenId(''); setMessage('') }} className="btn btn-outline self-end">सबै कर्मचारी</button>}
      </AdminHeading>
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {!data && !error && <p className="text-muted-foreground">खुल्दैछ…</p>}
      {data && !openId && (data.people.length ? <div className="overflow-x-auto rounded-2xl border border-border bg-card"><table className="w-full min-w-[44rem] text-sm"><thead><tr className="border-b border-border text-left">{['नाम', 'काम', 'छुट्टी', 'अनुपस्थित', 'ढिलो', 'समय', 'ओभरटाइम'].map((label) => <th key={label} scope="col" className="p-3 font-semibold">{label}</th>)}</tr></thead><tbody>{data.people.map(({ id, name, summary: work }) => <tr key={id} className="border-b border-border tabular-nums last:border-0"><th scope="row" className="p-3 text-left"><button type="button" onClick={() => setOpenId(id)} className="text-link">{name}</button></th><td className="p-3">{np(work.present)}</td><td className="p-3">{np(work.leave)}</td><td className={`p-3 ${work.absent ? 'font-semibold text-destructive' : ''}`}>{np(work.absent)}</td><td className="p-3">{np(work.late)}</td><td className="p-3">{showMinutes(work.minutes)}</td><td className="p-3">{showMinutes(work.overtimeMinutes)}</td></tr>)}</tbody></table></div> : <AdminEmpty>कर्मचारी सूचीमा अझै कोही छैन।</AdminEmpty>)}
      {data && person && <>
        <WorkNumbers work={person.summary} />
        {data.canCorrect && <form onSubmit={correct} className="panel mt-6">
          <h2 className="text-lg font-semibold">सही समय राख्नुहोस्</h2>
          <p className="mt-1 text-sm text-muted-foreground">चेक इन वा चेक आउट गर्न बिर्सेका लागि। नेपाली समय।</p>
          <div className="mt-4 flex flex-wrap items-end gap-3"><label className="label">दिन<input required type="date" max={data.today} value={form.day} onChange={(event) => setForm({ ...form, day: event.target.value })} className="field" /></label><label className="label">भित्र<input required type="time" value={form.check_in} onChange={(event) => setForm({ ...form, check_in: event.target.value })} className="field" /></label><label className="label">बाहिर<input type="time" value={form.check_out} onChange={(event) => setForm({ ...form, check_out: event.target.value })} className="field" /></label><button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'सेभ हुँदैछ…' : 'समय सेभ गर्नुहोस्'}</button></div>
        </form>}
        <h2 className="mb-3 mt-8 text-lg font-semibold">दिनहरू</h2>
        <DayList days={data.days} today={data.today} onCorrect={!data.canCorrect ? undefined : (day) => { setForm({ day: day.work_date, check_in: timeInput(day.check_in), check_out: timeInput(day.check_out) }); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
      </>}
    </>
  )
}
