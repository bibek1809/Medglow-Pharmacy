'use client'

import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { MonthPicker, Numbers, StatusTag, useStaff } from '@/components/StaffShell'
import { minutesLate, minutesWorked, np, shiftWords, showDay, showMinutes, showTime, type Attendance, type Shift, type WorkSummary } from '@/lib/staff-types'

export function WorkNumbers({ work }: { work: WorkSummary }) {
  return <Numbers items={[['काम गरेको दिन', np(work.present)], ['छुट्टी', np(work.leave)], ['अनुपस्थित', np(work.absent)], ['समय', showMinutes(work.minutes)], ['ओभरटाइम', showMinutes(work.overtimeMinutes)], ['ढिलो', np(work.late)], ['चेक आउट छुटेको', np(work.notCheckedOut)]]} />
}

export type Day = Attendance & { nepali: string; shift: Shift | null }

export function DayList({ days, today, onCorrect }: { days: Day[]; today: string; onCorrect?: (day: Day) => void }) {
  if (!days.length) return <AdminEmpty>यो महिना कुनै चेक इन छैन।</AdminEmpty>
  return <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">{days.map((day) => <li key={day.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
    <div><p className="font-medium">{showDay(day.work_date)}</p><p className="text-sm text-muted-foreground">{day.shift && shiftWords(day.shift)}</p></div>
    <div className="text-sm tabular-nums"><p>{showTime(day.check_in)} – {day.check_out ? showTime(day.check_out) : day.work_date < today ? 'चेक आउट छैन' : 'अहिले'}</p><p className="text-muted-foreground">{day.check_out ? showMinutes(minutesWorked(day)) : '–'}{minutesLate(day, day.shift) > 0 && ` · ${showMinutes(minutesLate(day, day.shift))} ढिलो`}{day.note && ` · ${day.note}`}</p></div>
    <div className="flex items-center gap-2"><StatusTag status={day.status} />{onCorrect && <button type="button" onClick={() => onCorrect(day)} className="btn btn-outline btn-small">सच्याउनुहोस्</button>}</div>
  </li>)}</ul>
}

export default function StaffAttendance() {
  const { me, error, setMonth } = useStaff()
  if (!me?.employee) return error || me ? null : <p className="text-muted-foreground">खुल्दैछ…</p>
  return (
    <>
      <AdminHeading title="हाजिरी" text="तपाईंको चेक इन, काम गरेको समय र बिदा।"><MonthPicker periods={me.periods} value={me.period} onChange={setMonth} /></AdminHeading>
      <WorkNumbers work={me.summary} />
      <h2 className="mb-3 mt-8 text-lg font-semibold">दिनहरू</h2>
      <DayList days={me.attendance} today={me.today} />
      <p className="mt-4 text-sm text-muted-foreground">चेक इन वा चेक आउट गर्न बिर्सनुभयो? सही समय राख्न सुपर एडमिनलाई भन्नुहोस्।</p>
    </>
  )
}
