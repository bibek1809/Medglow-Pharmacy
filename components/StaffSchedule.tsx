'use client'

import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Printer, Shuffle } from 'lucide-react'
import Link from '@/components/AppLink'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { coveringHead, hasDayOff, makePlan, planProblems, shiftProblems, type Near } from '@/lib/staff-schedule'
import { addDays, ALL_HOURS, englishDay, isHours, isScheduleMailed, isWorkShift, nepaliDate, np, PART_DAYS, partUsual, PROBATION, SHIFTS, shiftName, SHORT_DAYS, showDates, showDay, WEEKDAYS, type Hours, type Leave, type Level, type Plan, type Schedule, type Shift, type Wish, type WorkShift } from '@/lib/staff-types'

export type ScheduleData = {
  today: string; week: string; current: string; first: string; last: string; canChange: boolean; days: { day: string; nepali: string; holiday: string }[]
  me: string | null; planner: boolean; admin: boolean; pastLocked: boolean; near: Near; dayOffWishes: number[]; wishesOpen: boolean; closesAt: string; schedule: Schedule | null
  team: { id: string; name: string; level: Level; weekly_off: number | null; weekly_rest: boolean; joined_on: string; on_probation: boolean; mayWish: boolean }[]
  /** Part-time people with their usual hours. */
  part: { id: string; name: string; joined_on: string; hours: Shift[] }[]
  leaves: Pick<Leave, 'employee_id' | 'start_date' | 'end_date' | 'half' | 'status'>[]; wishes: Wish[]
}
export const LETTERS = { A: 'जुनसुकै सिफ्ट', M: 'बिहान', D: 'दिउँसो', E: 'बेलुका' } as const
export const COLOUR: Record<WorkShift | 'off' | 'part', string> = { morning: 'bg-amber-50 text-amber-950', day: 'bg-teal-50 text-teal-950', part: 'bg-lime-50 text-lime-950', evening: 'bg-primary text-primary-foreground', off: 'bg-secondary text-muted-foreground' }

const colourOf = (shift: Shift | undefined) => !shift ? '' : isHours(shift) ? COLOUR.part : COLOUR[isWorkShift(shift) ? shift : 'off']

export function wishText(wish: Wish) {
  const shifts = [...wish.shifts].flatMap((letter, index) => letter === 'A' ? [] : [`${SHORT_DAYS[index]} ${LETTERS[letter as 'M' | 'D' | 'E']}`])
  return [wish.day_off === null ? 'जुनसुकै दिन बिदा' : `${WEEKDAYS[wish.day_off]} बिदा`, ...shifts].join(', ')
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

  if (!data) return error ? <p role="alert" className="note-error">{error}</p> : <p className="text-muted-foreground">खुल्दैछ…</p>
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
  /** The same for somebody part-time: an admin lets them work all seven days of this week. */
  const tickPartNoOff = (member: ScheduleData['part'][number], on: boolean) => {
    if (!draft) return
    const closed = (index: number) => days[index].day < member.joined_on || (data.pastLocked && days[index].day < data.today)
    const usual = member.hours.findIndex((shift, index) => shift === 'off' && !closed(index)), free = usual >= 0 ? usual : [6, 5, 4, 3, 2, 1, 0].find((index) => !closed(index)) ?? 6
    setDraft({ ...draft, [member.id]: draft[member.id].map((shift, index) => closed(index) ? shift : on ? shift === 'off' ? (member.hours[index] === 'off' ? partUsual(index) : member.hours[index]) : shift : index === free ? 'off' : shift) })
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
  const tooMany = draft && !data.admin ? part.filter((member) => draft[member.id].filter(isHours).length > PART_DAYS && !((schedule?.plan[member.id] || []).filter(isHours).length > PART_DAYS)).map((member) => `${member.name} पार्ट-टाइम हुनुहुन्छ र हप्तामा बढीमा ${np(PART_DAYS)} दिन काम गर्नुहुन्छ। कृपया एक दिन बिदा छान्नुहोस्।`) : []
  const problems = draft ? [...tooMany, ...planProblems({ week, plan: draft, team, leaves: data.leaves, near: data.near, wishes: data.wishes, allowNoOff: data.admin })] : plan && planner && week >= data.current ? shiftProblems({ week, plan, team, leaves: data.leaves }) : []

  async function save() {
    setBusy(true); setError(''); setMessage('')
    try {
      const { later, mailed } = await adminFetch<{ later?: boolean; mailed?: boolean }>('/api/staff/schedule', { method: 'PUT', body: { week, plan: draft, version: schedule?.updated_at || null } })
      await load(week)
      setMessage(`तालिका प्रकाशित भयो। ${later ? `सबैले ${showDay(addDays(week, -1))} बिहान १० बजे इमेलमा पाउनेछन्।` : mailed ? 'बदलिएका दिनमा चिन्ह लगाएर सबैलाई फेरि इमेल पठाइयो।' : mailed === false ? 'इमेल पठाउन सकिएन। कृपया दिन बदलिएका साथीहरूलाई आफैँ भन्नुहोस्।' : 'आउने कुनै दिन बदलिएको छैन, त्यसैले इमेल पठाइएन।'}`)
    } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }

  return (
    <>
      <AdminHeading title="ड्युटी तालिका" text={showDates(week, days[6].day)}>
        <button type="button" aria-label="अघिल्लो हप्ता" disabled={busy || week <= data.first} onClick={() => go(-1)} className="btn btn-outline"><ChevronLeft className="size-4" aria-hidden="true" /></button>
        <button type="button" disabled={busy || week === data.current} onClick={() => { setMessage(''); load() }} className="btn btn-outline">यो हप्ता</button>
        <button type="button" aria-label="अर्को हप्ता" disabled={busy || week >= data.last} onClick={() => go(1)} className="btn btn-outline"><ChevronRight className="size-4" aria-hidden="true" /></button>
      </AdminHeading>
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}

      {!plan && <AdminEmpty>{week < data.current ? 'यो हप्ताको तालिका थिएन।' : team.length + part.length ? 'यो तालिका अझै बनेको छैन। शुक्रबार रातिसम्म कसैले नबनाए वेबसाइटले शनिबार बिहान आफैँ बनाउँछ।' : 'यो हप्ताको कर्मचारी सूचीमा कोही छैन।'}</AdminEmpty>}
      {plan && <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[46rem] border-collapse text-sm">
          <thead><tr className="border-b border-border"><th scope="col" className="sticky left-0 z-10 bg-card p-3 text-left font-semibold">नाम</th>{days.map(({ day, holiday }, index) => <th key={day} scope="col" className={`whitespace-nowrap p-2 text-center font-semibold ${day === data.today ? 'bg-secondary' : ''}`}>{SHORT_DAYS[index]} {nepaliDate(day)}<span className="block text-xs font-normal text-muted-foreground">{englishDay(day)}</span>{holiday && <span className="block text-xs font-normal text-destructive">{holiday}</span>}</th>)}</tr></thead>
          <tbody>{team.map((member) => <tr key={member.id} className="border-b border-border last:border-0">
            <th scope="row" className={`sticky left-0 z-10 bg-card p-3 text-left font-medium max-sm:max-w-28 ${member.id === data.me ? 'text-primary underline decoration-accent decoration-2 underline-offset-4' : ''}`}>{member.name}{member.on_probation && <span className="block text-xs font-normal text-muted-foreground">{PROBATION}</span>}{draft && data.admin && member.joined_on <= week && hasDayOff(member, team) && <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-xs font-normal"><input type="checkbox" checked={!draft[member.id].includes('off')} onChange={(event) => tickNoOff(member, event.target.checked)} className="size-4 shrink-0 accent-primary" />बिदा छैन</label>}</th>
            {days.map(({ day }, index) => {
              const shift = plan[member.id]?.[index], leave = isAway(member.id, day)
              if (day < member.joined_on) return <td key={day} className="p-1.5 text-center text-muted-foreground">–</td>
              if (leave && !leave.half && shift !== 'off') return <td key={day} className="p-1.5"><span className="block rounded-lg bg-red-50 px-1 py-2.5 text-center text-xs font-medium text-red-900">छुट्टी</span></td>
              if (draft) return <td key={day} className="p-1.5"><select disabled={data.pastLocked && day < data.today && !!schedule?.plan[member.id]} aria-label={`${member.name}, ${WEEKDAYS[index]}`} value={shift} onChange={(event) => setCell(member.id, index, event.target.value as Shift)} className={`w-full min-w-[5.5rem] rounded-lg border border-input disabled:opacity-60 px-1.5 py-2.5 text-xs font-medium ${colourOf(shift || 'off')}`}>{Object.entries(SHIFTS).map(([value, { name }]) => <option key={value} value={value} className="bg-white text-foreground">{name}</option>)}<option value="off" className="bg-white text-foreground">बिदा</option></select></td>
              return <td key={day} className="p-1.5"><span className={`block rounded-lg px-1 py-2.5 text-center text-xs font-medium ${colourOf(shift)}`}>{!shift ? '–' : shiftName(shift)}{leave?.half && <span className="block font-normal">आधा दिन छुट्टी</span>}</span></td>
            })}
          </tr>)}{part.map((member) => <tr key={member.id} className="border-b border-border last:border-0">
            <th scope="row" className={`sticky left-0 z-10 bg-card p-3 text-left font-medium max-sm:max-w-28 ${member.id === data.me ? 'text-primary underline decoration-accent decoration-2 underline-offset-4' : ''}`}>{member.name}<span className="block text-xs font-normal text-muted-foreground">पार्ट-टाइम</span>{draft && data.admin && member.joined_on <= week && <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-xs font-normal"><input type="checkbox" checked={!draft[member.id].includes('off')} onChange={(event) => tickPartNoOff(member, event.target.checked)} className="size-4 shrink-0 accent-primary" />बिदा छैन</label>}</th>
            {days.map(({ day }, index) => {
              const shift = plan[member.id]?.[index], leave = isAway(member.id, day)
              if (day < member.joined_on || !shift) return <td key={day} className="p-1.5 text-center text-muted-foreground">–</td>
              if (leave && !leave.half && shift !== 'off') return <td key={day} className="p-1.5"><span className="block rounded-lg bg-red-50 px-1 py-2.5 text-center text-xs font-medium text-red-900">छुट्टी</span></td>
              if (draft && !(data.pastLocked && day < data.today)) return <td key={day} className="p-1.5 align-top"><select aria-label={`${member.name}, ${WEEKDAYS[index]}`} value={shift === 'off' ? 'off' : 'on'} onChange={(event) => setCell(member.id, index, event.target.value === 'off' ? 'off' : member.hours[index] === 'off' ? partUsual(index) : member.hours[index])} className={`w-full min-w-[6.5rem] rounded-lg border border-input px-1.5 py-2.5 text-xs font-medium ${colourOf(shift)}`}><option value="on" className="bg-white text-foreground">काम</option><option value="off" className="bg-white text-foreground">बिदा</option></select>{isHours(shift) && ([0, 6] as const).map((at) => <input key={at} type="time" required step={900} aria-label={`${member.name}, ${WEEKDAYS[index]}, ${at ? 'कहिलेसम्म' : 'कहिलेदेखि'}`} value={shift.slice(at, at + 5)} onChange={(event) => { const time = event.target.value; if (time) setCell(member.id, index, (at ? `${shift.slice(0, 5)}-${time}` : `${time}-${shift.slice(6)}`) as Hours) }} className="mt-1 w-full rounded-lg border border-input bg-card px-1 py-1.5 text-xs" />)}</td>
              return <td key={day} className="p-1.5"><span className={`block rounded-lg px-1 py-2.5 text-center text-xs font-medium ${colourOf(shift)}`}>{shiftName(shift)}{leave?.half && <span className="block font-normal">आधा दिन छुट्टी</span>}</span></td>
            })}
          </tr>)}</tbody>
        </table>
      </div>}
      <p className="mt-3 text-sm text-muted-foreground">{ALL_HOURS}{schedule && !draft && (schedule.automatic ? ' यो तालिका वेबसाइटले बनाएको हो।' : ` बनाउने: ${schedule.made_by}।`)}{allDay && ` टिम अझै सानो भएकाले ${allDay.name} बिहान ७ देखि बेलुका ८ बजेसम्म पसलमा हुनुहुन्छ।`}</p>

      {planner && !editable && week >= data.current && <p className="mt-2 text-sm text-muted-foreground">हेड वा एडमिनले मात्र तालिका बदल्न सक्छन्। हप्ता सुरु हुनुअघिको शनिबारदेखि एडमिनले मात्र।</p>}

      {problems.length > 0 && <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950"><p className="font-medium">{draft ? 'कृपया यो फेरि हेर्नुहोस्:' : 'कृपया यो हेर्नुहोस्:'}</p><ul className="mt-2 list-disc space-y-1 pl-5">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul></div>}
      {draft && !schedule && week > data.current && <p className="mt-4 text-sm text-muted-foreground">यो तालिका प्रकाशित गरेपछि यो हप्ताको इच्छा कसैले बदल्न सक्दैन।</p>}
      {draft && data.admin && <p className="mt-4 text-sm text-muted-foreground">“बिदा छैन”: त्यो हप्ता सातै दिन काम हुन्छ। फुल-टाइम कर्मचारीको त्यो बिदा हप्ता सकिएपछि जम्मा हुन्छ, र पछि धेरै दिन सँगै पनि लिन सकिन्छ।</p>}
      {draft && schedule && data.admin && isScheduleMailed(week) && week >= data.current && <p className="mt-2 text-sm text-muted-foreground">यो तालिका सबैले पाइसकेका छन्। बदलेर प्रकाशित गरेपछि बदलिएका दिनमा चिन्ह लगाएर इमेल र फोनमा फेरि जान्छ।</p>}
      <div className="mt-5 flex flex-wrap gap-3 print:hidden">
        {draft ? <><button type="button" disabled={busy || tooMany.length > 0} onClick={save} className="btn btn-primary">{busy ? 'प्रकाशित हुँदैछ…' : 'तालिका प्रकाशित गर्नुहोस्'}</button><button type="button" disabled={busy} onClick={generate} className="btn btn-outline"><Shuffle className="size-4" aria-hidden="true" />अर्को बनाउनुहोस्</button><button type="button" disabled={busy} onClick={() => setDraft(null)} className="btn btn-outline">रद्द गर्नुहोस्</button></>
          : <>{editable && team.length + part.length > 0 && !schedule && <button type="button" onClick={generate} className="btn btn-primary"><Shuffle className="size-4" aria-hidden="true" />इच्छा हेरेर तालिका बनाउनुहोस्</button>}{editable && team.length + part.length > 0 && <button type="button" onClick={edit} className="btn btn-outline">{schedule ? 'तालिका बदल्नुहोस्' : 'आफैँ भर्नुहोस्'}</button>}{schedule && <button type="button" onClick={() => window.print()} className="btn btn-outline"><Printer className="size-4" aria-hidden="true" />प्रिन्ट</button>}</>}
      </div>

      {data.wishesOpen && <section className="mt-9 print:hidden"><h2 className="text-lg font-semibold">{planner ? 'यो हप्ताका इच्छाहरू' : 'यो हप्ताको मेरो इच्छा'}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{data.wishes.length ? data.wishes.map((wish) => `${planner ? `${team.find((member) => member.id === wish.employee_id)?.name || 'छोडिसकेको कर्मचारी'}: ` : ''}${wishText(wish)}`).join(' · ') : planner ? 'अझै कुनै इच्छा आएको छैन।' : 'तपाईंले अझै इच्छा पठाउनुभएको छैन।'}</p>
        <Link href={`${pathname.startsWith('/admin') ? '/admin' : '/staff'}/wishes?week=${week}`} className="btn btn-outline mt-4">{planner ? 'इच्छा हेर्नुहोस् र भर्नुहोस्' : data.wishes.length ? 'मेरो इच्छा बदल्नुहोस्' : 'मेरो इच्छा पठाउनुहोस्'}</Link>
      </section>}
    </>
  )
}
