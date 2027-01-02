'use client'

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { BadgeCheck, BellRing, CalendarDays, CalendarHeart, CalendarRange, Clock, House, IdCard } from 'lucide-react'
import { TeamFrame, type MenuItem } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import type { Attendance, Employee, Holiday, Leave, Period, Shift, WorkSummary } from '@/lib/staff-types'

export type Me = {
  person: { name: string; email: string; admin: boolean; superAdmin: boolean; approver: boolean; planner: boolean }
  today: string; todayNepali: string; waiting: number; employee: Employee | null
  hoursPerDay: number; months: { start: string; end: string }; atShop: boolean; shopReady: boolean; now: Attendance | null; shift: Shift | null; tomorrow: Shift | null
  nextWeek: { week: string; ready: boolean; wishesOpen: boolean }
  periods: Period[]; period: string; attendance: (Attendance & { nepali: string; shift: Shift | null })[]; summary: WorkSummary
  holidays: Holiday[]
  collected: { saved: number; used: number; waiting: number; left: number }
  leave: { requests: (Leave & { nepali: string })[] }
}
type Staff = { me: Me | null; error: string; month: string; setMonth: (key: string) => void; reload: () => Promise<void> }

const StaffContext = createContext<Staff>({ me: null, error: '', month: '', setMonth: () => undefined, reload: async () => undefined })
export const useStaff = () => useContext(StaffContext)

const NAV: (MenuItem & { own?: boolean })[] = [
  { href: '/staff', label: 'My page', icon: House },
  { href: '/staff/schedule', label: 'Schedule', icon: CalendarRange },
  { href: '/staff/leave', label: 'Leave', icon: CalendarDays, own: true },
  { href: '/staff/attendance', label: 'Attendance', icon: Clock, own: true },
]

export default function StaffShell({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null)
  const [error, setError] = useState('')
  const [month, setMonth] = useState('')

  const reload = useCallback(async () => {
    try { setMe(await adminFetch<Me>(`/api/staff/me${month ? `?month=${month}` : ''}`)); setError('') } catch (problem) { setError(errorText(problem)) }
  }, [month])
  useEffect(() => { reload() }, [reload])
  // The page often stays open on a phone: look again when the person comes back to it.
  useEffect(() => {
    let last = Date.now()
    const look = () => { if (document.visibilityState === 'visible' && Date.now() - last > 60_000) { last = Date.now(); reload() } }
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [reload])

  const items = [
    ...NAV.filter((item) => !item.own || me?.employee),
    ...(me && (me.person.planner || !me.employee?.part_time) ? [{ href: '/staff/wishes', label: me.person.planner ? 'Staff wishes' : 'My wishes', icon: CalendarHeart }] : []),
    ...(me?.person.approver ? [{ href: '/staff/approvals', label: 'Approvals', icon: BadgeCheck, count: me.waiting }] : []),
    { href: '/staff/notifications', label: 'Notifications', icon: BellRing },
    ...(me?.person.admin ? [{ href: '/admin/staff', label: 'Manage staff', icon: IdCard }] : []),
  ]
  return (
    <TeamFrame section="hris" hrisHome={me?.person.admin ? '/admin/staff' : '/staff'} items={items} email={me?.person.email || ''}>
      <StaffContext.Provider value={{ me, error, month, setMonth, reload }}>
        {error && <p role="alert" className="note-error mb-4">{error}</p>}
        {children}
      </StaffContext.Provider>
    </TeamFrame>
  )
}

const COLOURS: Record<string, string> = { approved: 'bg-emerald-50 text-emerald-900', waiting: 'bg-amber-50 text-amber-950', rejected: 'bg-red-50 text-red-900', cancelled: 'bg-secondary text-secondary-foreground', info: 'bg-secondary text-secondary-foreground' }
const WORDS: Record<string, string> = { approved: 'Approved', waiting: 'Waiting for approval', rejected: 'Not approved', cancelled: 'Cancelled' }
export function StatusTag({ status, children }: { status: string; children?: ReactNode }) {
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${COLOURS[status] || 'bg-secondary'}`}>{children || WORDS[status] || status}</span>
}

export function MonthPicker({ periods, value, onChange }: { periods: Period[]; value: string; onChange: (key: string) => void }) {
  return <label className="label">Month<select value={value} onChange={(event) => onChange(event.target.value)} className="field min-w-44">{periods.map((period) => <option key={period.key} value={period.key}>{period.name}</option>)}</select></label>
}

export function Numbers({ items }: { items: [string, ReactNode][] }) {
  return <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-4">{items.map(([label, value]) => <div key={label} className="bg-card p-4"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd></div>)}</dl>
}
