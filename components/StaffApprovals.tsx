'use client'

import { useCallback, useEffect, useState } from 'react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { StatusTag, useStaff } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { HALVES, shiftHours, showDates, showDay, showDays, showTime, type Attendance, type Decision, type Half, type Leave, type LeaveKind, type Shift } from '@/lib/staff-types'

type Named<T> = T & { name: string; jobTitle: string }
type Member = { id: string; name: string; jobTitle: string; partTime: boolean; shift: Shift | null; check_in: string | null; check_out: string | null; status: Decision | null; leave: { kind: LeaveKind; half: Half } | null }
type Data = { canDecide: boolean; today: string; todayNepali: string; leaves: Named<Leave & { nepali: string }>[]; checks: Named<Attendance>[]; team: Member[]; soon: { id: string; name: string; start_date: string; end_date: string; half: Half }[] }

/** What the website changed in the schedule after leave was approved. null: it did not work. */
type Cover = { changed: string[]; empty: string[]; mailed?: boolean }

export default function StaffApprovals() {
  const { reload: reloadMenu } = useStaff()
  const [data, setData] = useState<Data | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [cover, setCover] = useState<Cover | null | undefined>()
  const load = useCallback(() => adminFetch<Data>('/api/staff/approvals').then(setData), [])
  useEffect(() => { load().catch((problem) => setError(errorText(problem))) }, [load])

  async function decide(url: string, id: string, action: 'approve' | 'reject', name: string) {
    setBusy(id); setError(''); setMessage(''); setCover(undefined)
    try {
      const { mailed, schedule } = await adminFetch<{ mailed?: boolean; schedule?: Cover | null }>(url, { method: 'PATCH', body: { id, action, note: notes[id] || '' } })
      setMessage(`${action === 'approve' ? 'स्वीकृत' : 'अस्वीकृत'}: ${name}।${mailed === true ? ' उहाँलाई इमेल गयो।' : mailed === false ? ' इमेल पठाउन सकिएन, तर उहाँले आफ्नो पृष्ठमा देख्नुहुन्छ।' : ''}`)
      setCover(schedule)
    } catch (problem) { setError(errorText(problem)) }
    await load().catch(() => undefined); reloadMenu(); setBusy('')
  }
  const buttons = (url: string, row: { id: string; name: string }) => (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <label className="label min-w-0 flex-1 basis-52">टिप्पणी (नलेखे पनि हुन्छ)<input value={notes[row.id] || ''} maxLength={200} onChange={(event) => setNotes({ ...notes, [row.id]: event.target.value })} className="field" /></label>
      <button type="button" disabled={!!busy} onClick={() => decide(url, row.id, 'approve', row.name)} className="btn btn-primary">स्वीकृत गर्नुहोस्</button>
      <button type="button" disabled={!!busy} onClick={() => decide(url, row.id, 'reject', row.name)} className="btn btn-danger">अस्वीकृत गर्नुहोस्</button>
    </div>
  )
  return (
    <>
      <AdminHeading title="छुट्टी र चेक इन" text={data ? showDay(data.today) : 'खुल्दैछ…'} />
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {cover === null && <p role="alert" className="note-error mb-4">छुट्टी स्वीकृत भयो, तर तालिका बदल्न सकिएन। कृपया तालिका खोलेर यी दिन हेर्नुहोस्।</p>}
      {cover && cover.changed.length > 0 && <div role="status" className="note-ok mb-4"><p className="font-semibold">कुनै सिफ्ट खाली नरहोस् भनेर वेबसाइटले तालिका बदल्यो:</p><ul className="mt-1 list-disc pl-5">{cover.changed.map((line) => <li key={line}>{line}</li>)}</ul><p className="mt-1">{cover.mailed ? 'यी साथीहरूलाई इमेल गयो।' : cover.mailed === false ? 'इमेल पठाउन सकिएन। कृपया आफैँ भन्नुहोस्।' : 'सबैले शनिबार बिहान १० बजे इमेलमा तालिका पाउनेछन्।'}</p></div>}
      {cover && cover.empty.length > 0 && <div role="alert" className="note-error mb-4"><p className="font-semibold">यी सिफ्ट लिन मिल्ने कोही छैन। कृपया तालिका आफैँ बदल्नुहोस्:</p><ul className="mt-1 list-disc pl-5">{cover.empty.map((line) => <li key={line}>{line}</li>)}</ul></div>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {data && <>
        {!data.canDecide && <p className="mb-6 text-sm text-muted-foreground">छुट्टी र चेक इनको जवाफ हेड वा सुपर एडमिनले आफ्नै लगइनबाट दिनुहुन्छ।</p>}
        {data.canDecide && <><h2 className="mb-3 text-lg font-semibold">छुट्टीका अनुरोध</h2>
        {!data.leaves.length && <AdminEmpty>कुनै छुट्टीको अनुरोध बाँकी छैन।</AdminEmpty>}
        <ul className="space-y-3">{data.leaves.map((leave) => <li key={leave.id} className="panel !p-4"><p className="font-semibold">{leave.name}{leave.jobTitle && <span className="font-normal text-muted-foreground">, {leave.jobTitle}</span>}</p><p className="mt-1">{showDates(leave.start_date, leave.end_date)} · {leave.half ? HALVES[leave.half] : showDays(leave.days)}{leave.kind === 'collected' && ' · जम्मा भएको बिदाबाट'}</p><p className="mt-2 break-words text-sm">{leave.reason}</p>{buttons('/api/staff/leave', leave)}</li>)}</ul>
        <h2 className="mb-3 mt-8 text-lg font-semibold">पसलको Wi-Fi बिनाका चेक इन</h2>
        {!data.checks.length && <AdminEmpty>कुनै चेक इन बाँकी छैन।</AdminEmpty>}
        <ul className="space-y-3">{data.checks.map((check) => <li key={check.id} className="panel !p-4"><p className="font-semibold">{check.name}</p><p className="mt-1 text-sm">{showDay(check.work_date)} · भित्र {showTime(check.check_in)}{check.in_at_shop ? ', पसलमा' : ', पसलबाहिर'}{check.check_out && ` · बाहिर ${showTime(check.check_out)}${check.out_at_shop ? ', पसलमा' : ', पसलबाहिर'}`}</p>{buttons('/api/staff/approvals', check)}</li>)}</ul></>}
        <h2 className={`mb-3 text-lg font-semibold ${data.canDecide ? 'mt-8' : ''}`}>आजको टिम</h2>
        {!data.team.length && <AdminEmpty>कर्मचारी सूचीमा अझै कोही छैन।</AdminEmpty>}
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">{data.team.map((member) => <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div><p className="font-medium">{member.name}</p><p className="text-sm text-muted-foreground">{member.jobTitle}</p></div><div className="flex items-center gap-3 text-sm">
          {member.leave && <StatusTag status="info">छुट्टी{member.leave.half && `, ${HALVES[member.leave.half].toLowerCase()}`}</StatusTag>}
          {member.check_in ? <><span className="tabular-nums">{showTime(member.check_in)}{member.check_out ? ` – ${showTime(member.check_out)}` : ', काममा'}</span>{member.status !== 'approved' && member.status && <StatusTag status={member.status} />}</> : !member.leave && <span className="text-muted-foreground">{member.partTime && (!member.shift || member.shift === 'off') ? 'पार्ट-टाइम' : member.shift === 'off' ? 'बिदा' : `चेक इन भएको छैन${member.shift ? `, ${shiftHours(member.shift)}` : ''}`}</span>}
        </div></li>)}</ul>
        {data.soon.length > 0 && <><h2 className="mb-3 mt-8 text-lg font-semibold">आउने दुई हप्तामा छुट्टीमा</h2><ul className="panel space-y-2 text-sm">{data.soon.map((row) => <li key={row.id} className="flex flex-wrap justify-between gap-2"><span className="font-medium">{row.name}</span><span className="text-muted-foreground">{showDates(row.start_date, row.end_date)}{row.half && `, ${HALVES[row.half].toLowerCase()}`}</span></li>)}</ul></>}
      </>}
    </>
  )
}
