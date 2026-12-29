'use client'

import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { MonthPicker, Numbers, StatusTag, useStaff } from '@/components/StaffShell'
import { minutesLate, minutesWorked, SHIFTS, showDay, showMinutes, showTime, type Attendance, type Shift, type WorkSummary } from '@/lib/staff-types'

export function WorkNumbers({ work }: { work: WorkSummary }) {
  return <Numbers items={[['Days worked', work.present], ['Leave', work.leave], ['Absent', work.absent], ['Hours', showMinutes(work.minutes)], ['Overtime', showMinutes(work.overtimeMinutes)], ['Late', work.late], ['Forgot to check out', work.notCheckedOut]]} />
}

export type Day = Attendance & { nepali: string; shift: Shift | null }

export function DayList({ days, today, onCorrect }: { days: Day[]; today: string; onCorrect?: (day: Day) => void }) {
  if (!days.length) return <AdminEmpty>No check-ins in this month.</AdminEmpty>
  return <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">{days.map((day) => <li key={day.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
    <div><p className="font-medium">{showDay(day.work_date)}</p><p className="text-sm text-muted-foreground">{day.nepali}{day.shift && (day.shift === 'off' ? ' · Day off' : ` · ${SHIFTS[day.shift].name} shift`)}</p></div>
    <div className="text-sm tabular-nums"><p>{showTime(day.check_in)} to {day.check_out ? showTime(day.check_out) : day.work_date < today ? 'no check-out' : 'now'}</p><p className="text-muted-foreground">{day.check_out ? showMinutes(minutesWorked(day)) : '–'}{minutesLate(day, day.shift) > 0 && ` · late by ${showMinutes(minutesLate(day, day.shift))}`}{day.note && ` · ${day.note}`}</p></div>
    <div className="flex items-center gap-2"><StatusTag status={day.status} />{onCorrect && <button type="button" onClick={() => onCorrect(day)} className="btn btn-outline btn-small">Correct</button>}</div>
  </li>)}</ul>
}

export default function StaffAttendance() {
  const { me, error, setMonth } = useStaff()
  if (!me?.employee) return error || me ? null : <p className="text-muted-foreground">Loading…</p>
  return (
    <>
      <AdminHeading title="Attendance" text="Your check-ins, hours and days off."><MonthPicker periods={me.periods} value={me.period} onChange={setMonth} /></AdminHeading>
      <WorkNumbers work={me.summary} />
      <h2 className="mb-3 mt-8 text-lg font-semibold">Days</h2>
      <DayList days={me.attendance} today={me.today} />
      <p className="mt-4 text-sm text-muted-foreground">You forgot to check in or out? Ask the super admin to write the right time.</p>
    </>
  )
}
