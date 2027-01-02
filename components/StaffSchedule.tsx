'use client'

import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Printer, Shuffle } from 'lucide-react'
import Link from '@/components/AppLink'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { coveringHead, hasDayOff, makePlan, planProblems, shiftProblems, type Near } from '@/lib/staff-schedule'
import { addDays, ALL_HOURS, isHours, isScheduleMailed, isWorkShift, PART_DAYS, partUsual, SHIFTS, shiftName, showDates, showDay, WEEKDAYS, type Hours, type Leave, type Level, type Plan, type Schedule, type Shift, type Wish, type WorkShift } from '@/lib/staff-types'

export type ScheduleData = {
  today: string; week: string; current: string; first: string; last: string; canChange: boolean; days: { day: string; nepali: string; holiday: string }[]
  me: string | null; planner: boolean; admin: boolean; pastLocked: boolean; near: Near; dayOffWishes: number[]; wishesOpen: boolean; closesAt: string; schedule: Schedule | null
  team: { id: string; name: string; level: Level; weekly_off: number | null; weekly_rest: boolean; joined_on: string; on_probation: boolean; mayWish: boolean }[]
  /** Part-time people with their usual hours. */
  part: { id: string; name: string; joined_on: string; hours: Shift[] }[]
  leaves: Pick<Leave, 'employee_id' | 'start_date' | 'end_date' | 'half' | 'status'>[]; wishes: Wish[]
}
export const LETTERS = { A: 'Any shift', M: 'Morning', D: 'Day', E: 'Evening' } as const
export const COLOUR: Record<WorkShift | 'off' | 'part', string> = { morning: 'bg-amber-50 text-amber-950', day: 'bg-teal-50 text-teal-950', part: 'bg-lime-50 text-lime-950', evening: 'bg-primary text-primary-foreground', off: 'bg-secondary text-muted-foreground' }

const colourOf = (shift: Shift | undefined) => !shift ? '' : isHours(shift) ? COLOUR.part : COLOUR[isWorkShift(shift) ? shift : 'off']

export function wishText(wish: Wish) {
  const shifts = [...wish.shifts].flatMap((letter, index) => letter === 'A' ? [] : [`${WEEKDAYS[index].slice(0, 3)} ${LETTERS[letter as 'M' | 'D' | 'E'].toLowerCase()}`])
  return [wish.day_off === null ? 'any day off' : `${WEEKDAYS[wish.day_off]} off`, ...shifts].join(', ')
}

export default function StaffSchedule() {
  const pathname = usePathname() || ''
  const [data, setData] = useState<ScheduleData | null>(null)
  const [draft, setDraft] = useState<Plan | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (week?: string) => {
    setError('')
    try { setData(await adminFetch<ScheduleData>(`/api/staff/schedule${week ? `?week=${week}` : ''}`)); setDraft(null) } catch (problem) { setError(errorText(problem)) }
  }, [])
  useEffect(() => { load(new URL(window.location.href).searchParams.get('week') || undefined) }, [load])

  if (!data) return error ? <p role="alert" className="note-error">{error}</p> : <p className="text-muted-foreground">Loading…</p>
  const { week, days, team, part, schedule, planner } = data
  const go = (step: number) => { setMessage(''); load(addDays(week, step * 7)) }
  const plan = draft || schedule?.plan || null
  const editable = data.canChange, allDay = team.length > 1 ? coveringHead(team) : undefined
  const partRows = (): Plan => Object.fromEntries(part.map((member) => [member.id, schedule?.plan[member.id] ? [...schedule.plan[member.id]] : days.map(({ day }, index) => day < member.joined_on ? 'off' : member.hours[index])]))
  const setCell = (id: string, index: number, shift: Shift) => draft && setDraft({ ...draft, [id]: draft[id].map((old, at) => at === index ? shift : old) })
  /** An admin can take the day off away for this week. The person collects it. Without the tick one day is free again. */
  const tickNoOff = (member: ScheduleData['team'][number], on: boolean) => {
    if (!draft) return
    const closed = (index: number) => days[index].day < member.joined_on || (data.pastLocked && days[index].day < data.today)
    const free = [member.weekly_off ?? 6, 5, 4, 3, 2, 1, 0, 6].find((index) => !closed(index)) ?? 6
    const counts = (index: number, shift: Shift) => team.filter((other) => other.id !== member.id && draft[other.id][index] === shift).length
    setDraft({ ...draft, [member.id]: draft[member.id].map((shift, index) => closed(index) ? shift : on ? shift === 'off' ? counts(index, 'evening') < counts(index, 'morning') ? 'evening' : 'morning' : shift : index === free ? 'off' : shift) })
  }
  const generate = () => {
    const keep = draft && data.admin ? team.filter((member) => !draft[member.id].includes('off')).map((member) => member.id) : [] // the ticks stay
    const fresh = { ...makePlan({ week, team, wishes: data.wishes, leaves: data.leaves, near: data.near, noOff: keep }), ...(draft ? Object.fromEntries(part.map(({ id }) => [id, draft[id]])) : partRows()) }
    // Days that are over stay as they were.
    if (schedule) for (const { id } of team) days.forEach(({ day }, index) => { if (day < data.today && schedule.plan[id]) fresh[id][index] = schedule.plan[id][index] })
    setDraft(fresh); setMessage('')
  }
  const edit = () => { setMessage(''); setDraft({ ...partRows(), ...Object.fromEntries(team.map((member) => [member.id, schedule?.plan[member.id] ? [...schedule.plan[member.id]] : days.map((_, index) => index === member.weekly_off ? 'off' as Shift : 'morning' as Shift)])) }) }
  const isAway = (id: string, day: string) => data.leaves.find((leave) => leave.employee_id === id && leave.start_date <= day && leave.end_date >= day)
  const tooMany = draft ? part.filter((member) => draft[member.id].filter(isHours).length > PART_DAYS).map((member) => `${member.name} is part-time and works on at most ${PART_DAYS} days. Please choose a day off.`) : []
  const problems = draft ? [...tooMany, ...planProblems({ week, plan: draft, team, leaves: data.leaves, near: data.near, wishes: data.wishes, allowNoOff: data.admin })] : plan && planner && week >= data.current ? shiftProblems({ week, plan, team, leaves: data.leaves }) : []

  async function save() {
    setBusy(true); setError(''); setMessage('')
    try {
      const { later, mailed } = await adminFetch<{ later?: boolean; mailed?: boolean }>('/api/staff/schedule', { method: 'PUT', body: { week, plan: draft, version: schedule?.updated_at || null } })
      await load(week)
      setMessage(`The schedule is published. ${later ? `Everybody gets it by email on ${showDay(addDays(week, -1))} at 10 am.` : mailed ? 'Everybody got it again by email, with the changed days marked.' : mailed === false ? 'The email could not be sent. Please tell the people whose days changed.' : 'No coming day changed, so no email was sent.'}`)
    } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }

  return (
    <>
      <AdminHeading title="Schedule" text={`${showDates(week, days[6].day)} · ${days[0].nepali} to ${days[6].nepali}`}>
        <button type="button" aria-label="Week before" disabled={busy || week <= data.first} onClick={() => go(-1)} className="btn btn-outline"><ChevronLeft className="size-4" aria-hidden="true" /></button>
        <button type="button" disabled={busy || week === data.current} onClick={() => { setMessage(''); load() }} className="btn btn-outline">This week</button>
        <button type="button" aria-label="Week after" disabled={busy || week >= data.last} onClick={() => go(1)} className="btn btn-outline"><ChevronRight className="size-4" aria-hidden="true" /></button>
      </AdminHeading>
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}

      {!plan && <AdminEmpty>{week < data.current ? 'There was no schedule for this week.' : team.length + part.length ? 'This schedule is not made yet. If nobody makes it by Friday night, the website makes one by itself on Saturday morning.' : 'Nobody is on the staff list for this week.'}</AdminEmpty>}
      {plan && <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[46rem] border-collapse text-sm">
          <thead><tr className="border-b border-border"><th scope="col" className="sticky left-0 z-10 bg-card p-3 text-left font-semibold">Name</th>{days.map(({ day, holiday }, index) => <th key={day} scope="col" className={`p-2 text-center font-semibold ${day === data.today ? 'bg-secondary' : ''}`}>{WEEKDAYS[index].slice(0, 3)} {Number(day.slice(8))}{holiday && <span className="block text-xs font-normal text-destructive">{holiday}</span>}</th>)}</tr></thead>
          <tbody>{team.map((member) => <tr key={member.id} className="border-b border-border last:border-0">
            <th scope="row" className={`sticky left-0 z-10 bg-card p-3 text-left font-medium max-sm:max-w-28 ${member.id === data.me ? 'text-primary underline decoration-accent decoration-2 underline-offset-4' : ''}`}>{member.name}{member.on_probation && <span className="block text-xs font-normal text-muted-foreground">Probation</span>}{draft && data.admin && member.joined_on <= week && hasDayOff(member, team) && <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-xs font-normal"><input type="checkbox" checked={!draft[member.id].includes('off')} onChange={(event) => tickNoOff(member, event.target.checked)} className="size-4 shrink-0 accent-primary" />No day off</label>}</th>
            {days.map(({ day }, index) => {
              const shift = plan[member.id]?.[index], leave = isAway(member.id, day)
              if (day < member.joined_on) return <td key={day} className="p-1.5 text-center text-muted-foreground">–</td>
              if (leave && !leave.half && shift !== 'off') return <td key={day} className="p-1.5"><span className="block rounded-lg bg-red-50 px-1 py-2.5 text-center text-xs font-medium text-red-900">Leave</span></td>
              if (draft) return <td key={day} className="p-1.5"><select disabled={data.pastLocked && day < data.today && !!schedule?.plan[member.id]} aria-label={`${member.name}, ${WEEKDAYS[index]}`} value={shift} onChange={(event) => setCell(member.id, index, event.target.value as Shift)} className={`w-full min-w-[5.5rem] rounded-lg border border-input disabled:opacity-60 px-1.5 py-2.5 text-xs font-medium ${colourOf(shift || 'off')}`}>{Object.entries(SHIFTS).map(([value, { name }]) => <option key={value} value={value} className="bg-white text-foreground">{name}</option>)}<option value="off" className="bg-white text-foreground">Day off</option></select></td>
              return <td key={day} className="p-1.5"><span className={`block rounded-lg px-1 py-2.5 text-center text-xs font-medium ${colourOf(shift)}`}>{!shift ? '–' : shiftName(shift)}{leave?.half && <span className="block font-normal">half leave</span>}</span></td>
            })}
          </tr>)}{part.map((member) => <tr key={member.id} className="border-b border-border last:border-0">
            <th scope="row" className={`sticky left-0 z-10 bg-card p-3 text-left font-medium max-sm:max-w-28 ${member.id === data.me ? 'text-primary underline decoration-accent decoration-2 underline-offset-4' : ''}`}>{member.name}<span className="block text-xs font-normal text-muted-foreground">Part-time</span></th>
            {days.map(({ day }, index) => {
              const shift = plan[member.id]?.[index], leave = isAway(member.id, day)
              if (day < member.joined_on || !shift) return <td key={day} className="p-1.5 text-center text-muted-foreground">–</td>
              if (leave && !leave.half && shift !== 'off') return <td key={day} className="p-1.5"><span className="block rounded-lg bg-red-50 px-1 py-2.5 text-center text-xs font-medium text-red-900">Leave</span></td>
              if (draft && !(data.pastLocked && day < data.today)) return <td key={day} className="p-1.5 align-top"><select aria-label={`${member.name}, ${WEEKDAYS[index]}`} value={shift === 'off' ? 'off' : 'on'} onChange={(event) => setCell(member.id, index, event.target.value === 'off' ? 'off' : member.hours[index] === 'off' ? partUsual(index) : member.hours[index])} className={`w-full min-w-[6.5rem] rounded-lg border border-input px-1.5 py-2.5 text-xs font-medium ${colourOf(shift)}`}><option value="on" className="bg-white text-foreground">Works</option><option value="off" className="bg-white text-foreground">Day off</option></select>{isHours(shift) && ([0, 6] as const).map((at) => <input key={at} type="time" required step={900} aria-label={`${member.name}, ${WEEKDAYS[index]}, ${at ? 'until' : 'from'}`} value={shift.slice(at, at + 5)} onChange={(event) => { const time = event.target.value; if (time) setCell(member.id, index, (at ? `${shift.slice(0, 5)}-${time}` : `${time}-${shift.slice(6)}`) as Hours) }} className="mt-1 w-full rounded-lg border border-input bg-card px-1 py-1.5 text-xs" />)}</td>
              return <td key={day} className="p-1.5"><span className={`block rounded-lg px-1 py-2.5 text-center text-xs font-medium ${colourOf(shift)}`}>{shiftName(shift)}{leave?.half && <span className="block font-normal">half leave</span>}</span></td>
            })}
          </tr>)}</tbody>
        </table>
      </div>}
      <p className="mt-3 text-sm text-muted-foreground">{ALL_HOURS}{schedule && !draft && (schedule.automatic ? ' The website made this schedule.' : ` Made by ${schedule.made_by}.`)}{allDay && ` ${allDay.name} is at the shop from 7 am to 8 pm, because the team is still small.`}</p>

      {planner && !editable && week >= data.current && <p className="mt-2 text-sm text-muted-foreground">Only a head or an admin can change the schedule. From the Saturday before the week starts, only an admin.</p>}

      {problems.length > 0 && <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950"><p className="font-medium">{draft ? 'Please look at this again:' : 'Please look at this:'}</p><ul className="mt-2 list-disc space-y-1 pl-5">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul></div>}
      {draft && !schedule && week > data.current && <p className="mt-4 text-sm text-muted-foreground">When you publish this schedule, nobody can change a wish for this week any more.</p>}
      {draft && data.admin && <p className="mt-4 text-sm text-muted-foreground">“No day off”: the person works the whole week, and the day is saved for them when the week is over. They can use collected days later, also several together.</p>}
      {draft && schedule && data.admin && isScheduleMailed(week) && week >= data.current && <p className="mt-2 text-sm text-muted-foreground">Everybody already has this schedule. When you publish the change, they get it again by email and pop-up, with the changed days marked.</p>}
      <div className="mt-5 flex flex-wrap gap-3 print:hidden">
        {draft ? <><button type="button" disabled={busy || tooMany.length > 0} onClick={save} className="btn btn-primary">{busy ? 'Publishing…' : 'Publish schedule'}</button><button type="button" disabled={busy} onClick={generate} className="btn btn-outline"><Shuffle className="size-4" aria-hidden="true" />Make another one</button><button type="button" disabled={busy} onClick={() => setDraft(null)} className="btn btn-outline">Cancel</button></>
          : <>{editable && team.length + part.length > 0 && !schedule && <button type="button" onClick={generate} className="btn btn-primary"><Shuffle className="size-4" aria-hidden="true" />Make the schedule from the wishes</button>}{editable && team.length + part.length > 0 && <button type="button" onClick={edit} className="btn btn-outline">{schedule ? 'Change the schedule' : 'Fill it in by hand'}</button>}{schedule && <button type="button" onClick={() => window.print()} className="btn btn-outline"><Printer className="size-4" aria-hidden="true" />Print</button>}</>}
      </div>

      {data.wishesOpen && <section className="mt-9 print:hidden"><h2 className="text-lg font-semibold">{planner ? 'Wishes for this week' : 'My wish for this week'}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{data.wishes.length ? data.wishes.map((wish) => `${planner ? `${team.find((member) => member.id === wish.employee_id)?.name || 'Somebody who left'}: ` : ''}${wishText(wish)}`).join(' · ') : planner ? 'No wishes yet.' : 'You have not sent a wish yet.'}</p>
        <Link href={`${pathname.startsWith('/admin') ? '/admin' : '/staff'}/wishes?week=${week}`} className="btn btn-outline mt-4">{planner ? 'See and enter wishes' : data.wishes.length ? 'Change my wish' : 'Send my wish'}</Link>
      </section>}
    </>
  )
}
