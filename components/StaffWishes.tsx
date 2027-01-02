'use client'

import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Clock, Lock, Moon, Pencil, Sun, TreePalm, Users, type LucideIcon } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { COLOUR, type ScheduleData } from '@/components/StaffSchedule'
import { StatusTag } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { besideFreeDay, hasDayOff, HEAD_OFF_FROM, wishClashes } from '@/lib/staff-schedule'
import { addDays, ALL_HOURS, LEVELS, showDates, showDay, WEEKDAYS, type Wish } from '@/lib/staff-types'

type Member = ScheduleData['team'][number]
type Choice = 'A' | 'M' | 'D' | 'E' | 'off'

const CHOICES: Record<Choice, { name: string; short: string; colour: string; icon?: LucideIcon }> = {
  A: { name: 'Any', short: 'Any', colour: 'border border-dashed border-input bg-card text-muted-foreground' },
  M: { name: 'Morning', short: 'Morn', colour: COLOUR.morning, icon: Sun },
  D: { name: 'Day', short: 'Day', colour: COLOUR.day, icon: Clock },
  E: { name: 'Evening', short: 'Eve', colour: COLOUR.evening, icon: Moon },
  off: { name: 'Day off', short: 'Off', colour: 'bg-accent text-accent-foreground', icon: TreePalm },
}
const choiceOn = (wish: Pick<Wish, 'day_off' | 'shifts'> | undefined, index: number): Choice => !wish ? 'A' : wish.day_off === index ? 'off' : wish.shifts[index] as Choice

/** Everybody sends the own wish here until the schedule is published. A senior and a head also write the wishes of the levels below, an admin everybody's. */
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
  const { week, team, planner, days } = data
  // The own row comes first, then the people whose wishes this person may write.
  const shown = (planner ? [...team] : team.filter((member) => member.id === data.me)).sort((a, b) => Number(b.id === data.me) - Number(a.id === data.me) || Number(b.mayWish) - Number(a.mayWish))
  const sent = team.filter((member) => data.wishes.some((wish) => wish.employee_id === member.id)).length
  const clashes = planner && data.wishesOpen ? wishClashes(team, data.wishes) : []
  const go = (step: number) => { setMessage(''); load(addDays(week, step * 7)) }

  return (
    <>
      <AdminHeading title={planner ? 'Staff wishes' : 'My wishes'} text={`${showDates(week, days[6].day)} · ${days[0].nepali} to ${days[6].nepali}`}>
        <button type="button" aria-label="Week before" disabled={week <= addDays(data.current, 7)} onClick={() => go(-1)} className="btn btn-outline"><ChevronLeft className="size-4" aria-hidden="true" /></button>
        <button type="button" aria-label="Week after" disabled={week >= data.last} onClick={() => go(1)} className="btn btn-outline"><ChevronRight className="size-4" aria-hidden="true" /></button>
      </AdminHeading>
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}

      {data.wishesOpen
        ? <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-primary px-5 py-4 text-primary-foreground"><div><p className="font-semibold">{`Wishes are open until ${showDay(addDays(week, -2)).replace(/ \d{4}$/, '')}, 8 pm`}</p><p className="mt-0.5 text-sm opacity-85">You can change them as often as you like until the schedule is published.</p></div>{planner && team.length > 0 && <p className="flex items-center gap-2 text-sm font-medium"><Users className="size-4" aria-hidden="true" />{sent} of {team.length} sent</p>}</div>
        : <p className="mb-5 flex items-start gap-3 rounded-2xl bg-secondary px-5 py-4 text-sm text-secondary-foreground"><Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{data.schedule && !data.schedule.automatic ? 'The schedule for this week is published, so nobody can change a wish any more. Only a head or an admin can change the schedule.' : 'Wishes for this week are closed.'}</p>}
      {clashes.length > 0 && <div className="mb-5 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-950"><p className="font-semibold">These wishes clash. Please talk with each other:</p><ul className="mt-1.5 list-disc space-y-1 pl-5">{clashes.map((clash) => <li key={clash.key}>{clash.text}</li>)}</ul></div>}

      {!shown.length && <AdminEmpty>{planner ? 'Nobody is on the staff list for this week.' : 'You are not on the schedule of this week, so you need no wish.'}</AdminEmpty>}
      <ul className="space-y-4">
        {shown.map((member) => {
          const wish = data.wishes.find((item) => item.employee_id === member.id), open = openId === member.id
          return <li key={member.id} className={`rounded-2xl border bg-card p-4 sm:p-5 ${open ? 'border-primary' : 'border-border'}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-semibold">{member.id === data.me ? 'My wish' : member.name} <span className="ml-1 font-normal"><StatusTag status="info">{LEVELS[member.level]}</StatusTag></span>{!wish && <span className="ml-2 text-sm font-normal text-muted-foreground">No wish yet</span>}</p>
              {data.wishesOpen && member.mayWish && !open && <button type="button" aria-label={`${wish ? 'Change' : 'Enter'} the wish of ${member.name}`} onClick={() => { setMessage(''); setOpenId(member.id) }} className={`btn btn-small ${member.id === data.me && !wish ? 'btn-primary' : 'btn-outline'}`}><Pencil className="size-3.5" aria-hidden="true" />{wish ? 'Change' : 'Enter wish'}</button>}
            </div>
            {open
              ? <WishForm key={week} member={member} data={data} canBeOff={hasDayOff(member, team)} saved={wish} onClose={() => setOpenId('')} onSaved={async () => { await load(week); setMessage(member.id === data.me ? 'Your wish is saved. You can change it until Friday night, or until the schedule is published.' : `The wish of ${member.name} is saved.`) }} />
              : wish && <><ol className="mt-3 grid grid-cols-7 gap-1 sm:gap-2">{days.map(({ day }, index) => { const choice = CHOICES[choiceOn(wish, index)]; return <li key={day} className="min-w-0 text-center"><span className="block text-xs text-muted-foreground">{WEEKDAYS[index].slice(0, 3)}</span><span className={`mt-1 block truncate rounded-lg px-0.5 py-2 text-xs font-medium ${choice.colour}`}><span className="sm:hidden" aria-hidden="true">{choice.short}</span><span className="max-sm:sr-only">{choice.name}</span></span></li> })}</ol>
                {wish.written_by && <p className="mt-3 text-sm text-muted-foreground">Last changed by {wish.written_by}</p>}
                {wish.note && <p className="mt-3 break-words text-sm text-muted-foreground">“{wish.note}”</p>}</>}
          </li>
        })}
      </ul>
      {shown.length > 0 && data.wishesOpen && <p className="mt-4 text-sm text-muted-foreground">When two people wish for the same day off, the first one gets it.</p>}
    </>
  )
}

function WishForm({ member, data, canBeOff, saved, onClose, onSaved }: { member: Member; data: ScheduleData; canBeOff: boolean; saved?: Wish; onClose: () => void; onSaved: () => Promise<void> }) {
  const [dayOff, setDayOff] = useState(canBeOff ? saved?.day_off ?? null : null)
  const [shifts, setShifts] = useState(saved?.shifts || 'AAAAAAA')
  const [note, setNote] = useState(saved?.note || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const own = member.id === data.me
  const others = (index: number) => data.dayOffWishes[index] - Number(saved?.day_off === index)
  const choose = (index: number, choice: Choice) => {
    setShifts(shifts.slice(0, index) + (choice === 'off' ? 'A' : choice) + shifts.slice(index + 1))
    if (choice === 'off') setDayOff(index)
    else if (dayOff === index) setDayOff(null)
  }
  async function save() {
    setBusy(true); setError('')
    try { await adminFetch('/api/staff/schedule', { method: 'POST', body: { employee_id: member.id, week: data.week, day_off: dayOff, shifts, note } }); await onSaved() } catch (problem) { setError(errorText(problem)); setBusy(false) }
  }
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-muted-foreground">Whole week:</span>{(['A', 'M', 'D', 'E'] as const).map((letter) => <button key={letter} type="button" aria-pressed={shifts === letter.repeat(7)} onClick={() => setShifts(letter.repeat(7))} className="chip">{CHOICES[letter].name}</button>)}</div>
      <div className="mt-4 grid gap-2 lg:grid-cols-7">
        {data.days.map(({ day, holiday }, index) => {
          const now = choiceOn({ day_off: dayOff, shifts }, index)
          return <fieldset key={day} className="flex min-w-0 items-center gap-2 rounded-xl border border-border p-2 lg:flex-col lg:items-stretch">
            <legend className="sr-only">{WEEKDAYS[index]}</legend>
            <p aria-hidden="true" className="w-12 shrink-0 text-center text-sm font-semibold leading-tight lg:w-auto lg:pb-1">{WEEKDAYS[index].slice(0, 3)} <span className="font-normal text-muted-foreground max-lg:block">{Number(day.slice(8))}</span>{holiday && <span className="block truncate text-xs font-normal text-destructive" title={holiday}>{holiday}</span>}</p>
            <div className={`grid min-w-0 flex-1 gap-1 ${canBeOff ? 'grid-cols-5' : 'grid-cols-4'} lg:grid-cols-1`}>{(Object.keys(CHOICES) as Choice[]).filter((choice) => choice !== 'off' || canBeOff).map((choice) => { const { name, colour, icon: Icon } = CHOICES[choice]; return <button key={choice} type="button" aria-pressed={now === choice} onClick={() => choose(index, choice)} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1 text-xs font-medium transition-colors lg:min-h-9 ${now === choice ? `${colour} ring-2 ring-primary ring-offset-1` : 'bg-muted text-muted-foreground hover:text-foreground'}`}>{Icon && <Icon className="size-3.5 max-sm:hidden" aria-hidden="true" />}{name}</button> })}</div>
          </fieldset>
        })}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">{ALL_HOURS}{canBeOff ? ' Choose one day off, or leave it open.' : member.level === 'head' && member.weekly_rest !== false ? ` A head can have a day off when there are at least ${HEAD_OFF_FROM} other employees who are not on probation.` : ` ${member.name} has no weekly day off.`}</p>
      {dayOff !== null && others(dayOff) > 0
        ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{others(dayOff) === 1 ? 'Somebody else also wants' : `${others(dayOff)} others also want`} {WEEKDAYS[dayOff]} off. Please talk with each other, or choose another day.</p>
        : dayOff !== null && besideFreeDay(data.week, member.id, dayOff, data.near, data.leaves) && <p className="mt-3 rounded-xl bg-secondary p-3 text-sm text-secondary-foreground">With {WEEKDAYS[dayOff]}, {own ? 'you have' : `${member.name} has`} two free days in a row. This is possible when nobody else wants {WEEKDAYS[dayOff]} off.</p>}
      <label className="label mt-4">Note (not needed)<input value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} className="field" /></label>
      {error && <p role="alert" className="note-error mt-4">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-3"><button type="button" disabled={busy} onClick={save} className="btn btn-primary">{busy ? 'Saving…' : 'Save wish'}</button><button type="button" disabled={busy} onClick={onClose} className="btn btn-outline">Cancel</button></div>
    </div>
  )
}
