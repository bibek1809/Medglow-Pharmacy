'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { LETTERS, wishText, type ScheduleData } from '@/components/StaffSchedule'
import { adminFetch, errorText } from '@/lib/admin-client'
import { hasDayOff, HEAD_OFF_FROM } from '@/lib/staff-schedule'
import { addDays, showDates, WEEKDAYS, type Wish } from '@/lib/staff-types'

type Member = ScheduleData['team'][number]

/** Everybody sends the own wish here before the schedule is made. A senior, a head or an admin sees all wishes and can enter them for others. */
export default function StaffWishes() {
  const [data, setData] = useState<ScheduleData | null>(null)
  const [openId, setOpenId] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const load = useCallback(async (week?: string) => {
    setError(''); setOpenId('')
    try {
      let next = await adminFetch<ScheduleData>(`/api/staff/schedule${week ? `?week=${week}` : ''}`)
      // Wishes are for coming weeks, so the page starts with the next one.
      if (next.week <= next.current) next = await adminFetch<ScheduleData>(`/api/staff/schedule?week=${addDays(next.current, 7)}`)
      setData(next)
    } catch (problem) { setError(errorText(problem)) }
  }, [])
  useEffect(() => { load(new URL(window.location.href).searchParams.get('week') || undefined) }, [load])

  if (!data) return error ? <p role="alert" className="note-error">{error}</p> : <p className="text-muted-foreground">Loading…</p>
  const { week, team, planner } = data
  const shown = planner ? team : team.filter((member) => member.id === data.me)
  const go = (step: number) => { setMessage(''); load(addDays(week, step * 7)) }

  return (
    <>
      <AdminHeading title={planner ? 'Staff wishes' : 'My wishes'} text={`${showDates(week, data.days[6].day)} · ${data.days[0].nepali} to ${data.days[6].nepali}`}>
        <button type="button" aria-label="Week before" disabled={week <= addDays(data.current, 7)} onClick={() => go(-1)} className="btn btn-outline"><ChevronLeft className="size-4" aria-hidden="true" /></button>
        <button type="button" aria-label="Week after" disabled={week >= data.last} onClick={() => go(1)} className="btn btn-outline"><ChevronRight className="size-4" aria-hidden="true" /></button>
      </AdminHeading>
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      <p className="mb-5 text-sm text-muted-foreground">{data.wishesOpen ? `${planner ? 'Employees send their own wishes. You can also enter one for them.' : 'Choose the day off and the shifts you would like.'} Please send wishes by Friday, 8 pm. ${!data.schedule ? 'The schedule follows them when it can.' : planner ? 'The schedule for this week is already made. After a change here, make it again on the Schedule page.' : 'The schedule for this week is already made. Your senior or head sees your new wish and decides.'}` : 'Wishes for this week are closed.'}</p>
      {!shown.length && <AdminEmpty>Nobody is on the staff list for this week.</AdminEmpty>}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {shown.map((member) => {
          const wish = data.wishes.find((item) => item.employee_id === member.id)
          return <li key={member.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0"><p className="font-medium">{member.name}</p><p className="break-words text-sm text-muted-foreground">{wish ? wishText(wish) : 'No wish'}{wish?.note && ` · ${wish.note}`}</p></div>
              {data.wishesOpen && openId !== member.id && <button type="button" aria-label={`${wish ? 'Change' : 'Enter'} the wish of ${member.name}`} onClick={() => { setMessage(''); setOpenId(member.id) }} className="btn btn-outline btn-small">{wish ? 'Change' : 'Enter wish'}</button>}
            </div>
            {openId === member.id && <WishForm member={member} canBeOff={hasDayOff(member, team)} week={week} saved={wish} onClose={() => setOpenId('')} onSaved={async () => { await load(week); setMessage(member.id === data.me ? 'Your wish is saved. You can change it until Friday night.' : `The wish of ${member.name} is saved.${data.schedule ? ' The schedule has not changed.' : ''}`) }} />}
          </li>
        })}
      </ul>
      {shown.length > 0 && <p className="mt-3 text-sm text-muted-foreground">When two people wish for the same day off, the first one gets it.</p>}
    </>
  )
}

function WishForm({ member, canBeOff, week, saved, onClose, onSaved }: { member: Member; canBeOff: boolean; week: string; saved?: Wish; onClose: () => void; onSaved: () => Promise<void> }) {
  const [dayOff, setDayOff] = useState(canBeOff ? saved?.day_off ?? null : null)
  const [shifts, setShifts] = useState(saved?.shifts || 'AAAAAAA')
  const [note, setNote] = useState(saved?.note || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    setBusy(true); setError('')
    try { await adminFetch('/api/staff/schedule', { method: 'POST', body: { employee_id: member.id, week, day_off: dayOff, shifts, note } }); await onSaved() } catch (problem) { setError(errorText(problem)); setBusy(false) }
  }
  return (
    <div className="mt-4 border-t border-border pt-4">
      {canBeOff
        ? <fieldset><legend className="text-sm font-medium">Day off</legend><div className="mt-2 flex flex-wrap gap-2"><button type="button" aria-pressed={dayOff === null} onClick={() => setDayOff(null)} className="chip">Any day</button>{WEEKDAYS.map((name, index) => <button key={name} type="button" aria-pressed={dayOff === index} onClick={() => setDayOff(index)} className="chip">{name}</button>)}</div></fieldset>
        : <p className="text-sm text-muted-foreground">{member.level === 'head' ? `A head can have a day off when there are at least ${HEAD_OFF_FROM} other employees who are not on probation.` : `${member.name} has no weekly day off.`}</p>}
      <fieldset className="mt-5"><legend className="text-sm font-medium">Shift</legend><div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">{WEEKDAYS.map((name, index) => dayOff === index ? null : <label key={name} className="label font-normal">{name}<select value={shifts[index]} onChange={(event) => setShifts(shifts.slice(0, index) + event.target.value + shifts.slice(index + 1))} className="field">{Object.entries(LETTERS).map(([letter, label]) => <option key={letter} value={letter}>{label}</option>)}</select></label>)}</div></fieldset>
      <label className="label mt-5">Note (not needed)<input value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} className="field" /></label>
      {error && <p role="alert" className="note-error mt-4">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={save} className="btn btn-primary">{busy ? 'Saving…' : 'Save wish'}</button><button type="button" disabled={busy} onClick={onClose} className="btn btn-outline">Cancel</button></div>
    </div>
  )
}
