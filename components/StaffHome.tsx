'use client'

import { useEffect, useState } from 'react'
import { LogIn, LogOut, Wifi, WifiOff } from 'lucide-react'
import Link from '@/components/AppLink'
import { AdminHeading } from '@/components/AdminShell'
import { StatusTag, useStaff } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { LEVELS, minutesLate, minutesWorked, SHIFTS, SHOP_WIFI, showDates, showDay, showMinutes, showTime, WEEKDAYS, type Shift } from '@/lib/staff-types'

export default function StaffHome() {
  const { me, error: loadError, reload } = useStaff()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [ask, setAsk] = useState<'in' | 'out' | ''>('')
  const [, tick] = useState(0)
  useEffect(() => { const timer = window.setInterval(() => tick((count) => count + 1), 30_000); return () => window.clearInterval(timer) }, [])

  const [alerts, setAlerts] = useState<{ link: string; me: { on: boolean; until: string | null } | null; connected: boolean } | null>(null)
  // A small reminder: without "Start alerts" the orders come by email. When it cannot be read, nothing is shown.
  useEffect(() => { adminFetch<NonNullable<typeof alerts>>('/api/staff/notify').then(setAlerts).catch(() => undefined) }, [me])

  if (!me) return loadError ? null : <p className="text-muted-foreground">Loading…</p>
  const { employee, now } = me
  if (!employee) return (
    <>
      <AdminHeading title={`Hello ${me.person.name}`} text="You are an admin, so you do not need to check in." />
      <div className="flex flex-wrap gap-3"><Link href="/staff/approvals" className="btn btn-primary">Approvals{me.waiting ? ` (${me.waiting})` : ''}</Link><a href="/admin/staff" className="btn btn-outline">Staff list</a></div>
    </>
  )

  async function check(action: 'in' | 'out') {
    setBusy(true); setError(''); setMessage(''); setAsk('')
    try {
      const { atShop } = await adminFetch<{ atShop: boolean }>('/api/staff/check', { method: 'POST', body: { action } })
      setMessage(`${action === 'in' ? 'You are checked in.' : 'You are checked out. Thank you for today.'}${atShop ? '' : ' You were not on the shop Wi-Fi, so your head has to approve it.'}`)
      await reload()
    } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }
  // Away from the shop Wi-Fi one more tap is needed, so that people connect first.
  const press = (action: 'in' | 'out') => me.atShop && !(action === 'out' && now?.check_out) ? check(action) : setAsk(action)
  const minutes = now ? now.check_out ? minutesWorked(now) : Math.max(0, Math.round((Date.now() - Date.parse(now.check_in)) / 60_000)) : 0
  const free = me.shift === 'off' ? 'Today is your day off.' : me.holidays[0]?.day === me.today ? `Today is a public holiday: ${me.holidays[0].name}.` : ''
  const shiftText = (shift: Shift | null) => !shift ? 'No schedule yet' : shift === 'off' ? 'Day off' : `${SHIFTS[shift].name}, ${SHIFTS[shift].hours}`
  const late = now ? minutesLate(now, me.shift) : 0
  const leaveToday = me.leave.requests.find((leave) => leave.status === 'approved' && leave.start_date <= me.today && leave.end_date >= me.today)
  const next = me.leave.requests.filter((leave) => ['waiting', 'approved'].includes(leave.status) && leave.end_date >= me.today).slice(-3).reverse()

  return (
    <>
      <AdminHeading title={`Namaste ${employee.full_name.split(' ')[0]}`} text={`${showDay(me.today)} · ${me.todayNepali}`} />
      <section className="panel" aria-labelledby="check-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="check-title" className="text-lg font-semibold">{!now ? 'You are not checked in' : now.check_out ? 'You are checked out' : 'You are at work'}</h2>
            {now && <p className="mt-1 text-muted-foreground">In {showTime(now.check_in)}{now.check_out && `, out ${showTime(now.check_out)}`} · {showMinutes(minutes)} of {showMinutes(me.hoursPerDay * 60)}{late > 0 && ` · late by ${showMinutes(late)}`}</p>}
            {!now && (leaveToday || free) && <p className="mt-1 text-muted-foreground">{leaveToday ? `You have approved leave today${leaveToday.half ? ' for half a day' : ''}.` : free}</p>}
            <p className="mt-3 flex items-center gap-2 text-sm">{me.atShop ? <><Wifi className="size-4 text-emerald-700" aria-hidden="true" />You are on the shop Wi-Fi</> : <><WifiOff className="size-4 text-amber-800" aria-hidden="true" />{me.shopReady ? 'You are not on the shop Wi-Fi' : 'The admin has not saved the shop Wi-Fi yet'}</>}</p>
          </div>
          {now && <StatusTag status={now.status} />}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {!now && <button type="button" disabled={busy} onClick={() => press('in')} className="btn btn-primary min-h-14 px-8 text-base"><LogIn className="size-5" aria-hidden="true" />{busy ? 'Saving…' : 'Check in'}</button>}
          {now && now.status !== 'rejected' && <button type="button" disabled={busy} onClick={() => press('out')} className={`btn ${now.check_out ? 'btn-outline' : 'btn-primary min-h-14 px-8 text-base'}`}><LogOut className="size-5" aria-hidden="true" />{busy ? 'Saving…' : now.check_out ? 'I worked longer: check out again' : 'Check out'}</button>}
        </div>
        {ask && <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-medium">{!me.atShop ? `Connect your phone to the shop Wi-Fi (${SHOP_WIFI}) and switch mobile data off. Then press "Look again". If you go on without it, your head has to approve it.` : 'Your check-out time changes to now.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">{!me.atShop && <button type="button" disabled={busy} onClick={() => { setAsk(''); reload() }} className="btn btn-primary btn-small">Look again</button>}<button type="button" disabled={busy} onClick={() => check(ask)} className="btn btn-outline btn-small">{me.atShop ? 'Yes, check out again' : `Check ${ask} without the shop Wi-Fi`}</button></div>
        </div>}
        {now?.status === 'rejected' && <p className="note-error mt-4">Your check-in was not approved{now.decided_by ? ` by ${now.decided_by}` : ''}. Please talk to your head.</p>}
        {message && <p role="status" className="note-ok mt-4">{message}</p>}
        {error && <p role="alert" className="note-error mt-4">{error}</p>}
      </section>

      {alerts?.connected && alerts.me?.on && !alerts.me.until && <section className="panel mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-56"><span className="block font-semibold">Order alerts are not started today</span><span className="text-sm text-muted-foreground">Send “Start alerts” to the shop’s WhatsApp, and new orders come to you for 24 hours.</span></p>
        <a href={alerts.link} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Start alerts for today</a>
      </section>}

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <section className="panel">
          <h2 className="text-lg font-semibold">My leave</h2>
          {!next.length && <p className="mt-3 text-muted-foreground">No leave is planned.</p>}
          {next.length > 0 && <ul className="mt-3 space-y-3 text-sm">{next.map((leave) => <li key={leave.id} className="flex flex-wrap items-center justify-between gap-2"><span>{showDates(leave.start_date, leave.end_date)}</span><StatusTag status={leave.status} /></li>)}</ul>}
          <Link href="/staff/leave" className="btn btn-outline mt-5">Ask for leave</Link>
        </section>
        {employee.part_time && <section className="panel">
          <h2 className="text-lg font-semibold">Products</h2>
          <p className="mt-3 text-muted-foreground">Add missing photos and correct the product details on the website.</p>
          <a href="/admin/products?show=no-photo" className="btn btn-outline mt-5">Open products</a>
        </section>}
        {!employee.part_time && <section className="panel">
          <h2 className="text-lg font-semibold">My shifts</h2>
          <dl className="mt-3 space-y-2">{([['Today', me.shift], ['Tomorrow', me.tomorrow]] as const).map(([label, shift]) => <div key={label} className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-semibold">{shiftText(shift)}</dd></div>)}</dl>
          {me.nextWeek.wishesOpen && <p className="mt-4 text-sm text-muted-foreground">Please send your wish for next week by Friday, 8 pm.</p>}
          <div className="mt-5 flex flex-wrap gap-2"><Link href={me.nextWeek.ready ? `/staff/schedule?week=${me.nextWeek.week}` : '/staff/schedule'} className="btn btn-outline">{me.nextWeek.ready ? 'See next week' : 'See the schedule'}</Link>{me.nextWeek.wishesOpen && <Link href="/staff/wishes" className="btn btn-outline">My wish</Link>}</div>
        </section>}
        <section className="panel">
          <h2 className="text-lg font-semibold">My details</h2>
          <dl className="mt-3 space-y-2 text-sm">{([['Job', employee.job_title || '–'], ['Type', `${LEVELS[employee.level]}${employee.part_time ? ', part-time' : ''}`], ['Working since', showDay(employee.joined_on)], ...(employee.part_time ? [] : [['Usual day off', employee.weekly_off === null ? 'From the schedule' : WEEKDAYS[employee.weekly_off]] as const]), ['Mobile', employee.phone ? `+${employee.phone}` : '–'], ['Emergency contact', employee.emergency_contact || '–'], ['Email', employee.email]] as const).map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-right font-medium">{value}</dd></div>)}</dl>
          <p className="mt-4 text-sm text-muted-foreground">Something is wrong? Tell the super admin.</p>
        </section>
        <section className="panel">
          <h2 className="text-lg font-semibold">Next public holidays</h2>
          {me.holidays.length ? <ul className="mt-3 space-y-2 text-sm">{me.holidays.map((holiday) => <li key={holiday.day} className="flex justify-between gap-4"><span>{holiday.name}</span><span className="shrink-0 text-muted-foreground">{showDay(holiday.day)}</span></li>)}</ul> : <p className="mt-3 text-muted-foreground">No holidays are planned yet.</p>}
        </section>
      </div>
    </>
  )
}
