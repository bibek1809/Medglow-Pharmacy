'use client'

import { useEffect, useState } from 'react'
import { LogIn, LogOut, Wifi, WifiOff } from 'lucide-react'
import Link from '@/components/AppLink'
import { AdminHeading } from '@/components/AdminShell'
import PhoneAlerts from '@/components/PhoneAlerts'
import { StatusTag, useStaff } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { LEVELS, minutesLate, minutesWorked, np, shiftWords, SHOP_WIFI, showDates, showDay, showDays, showMinutes, showTime, partWords, WEEKDAYS, type Shift } from '@/lib/staff-types'

export default function StaffHome() {
  const { me, error: loadError, reload } = useStaff()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [ask, setAsk] = useState<'in' | 'out' | ''>('')
  const [, tick] = useState(0)
  useEffect(() => { const timer = window.setInterval(() => tick((count) => count + 1), 30_000); return () => window.clearInterval(timer) }, [])

  if (!me) return loadError ? null : <p className="text-muted-foreground">खुल्दैछ…</p>
  const { employee, now } = me
  if (!employee) return (
    <>
      <AdminHeading title={`नमस्ते ${me.person.name}`} text="तपाईं एडमिन हुनुहुन्छ, त्यसैले चेक इन गर्नु पर्दैन।" />
      <div className="flex flex-wrap gap-3"><Link href="/staff/approvals" className="btn btn-primary">स्वीकृति{me.waiting ? ` (${np(me.waiting)})` : ''}</Link><a href="/admin/staff" className="btn btn-outline">कर्मचारी सूची</a></div>
      {me.person.superAdmin && <PhoneAlerts quiet />}
    </>
  )

  async function check(action: 'in' | 'out') {
    setBusy(true); setError(''); setMessage(''); setAsk('')
    try {
      const { atShop } = await adminFetch<{ atShop: boolean }>('/api/staff/check', { method: 'POST', body: { action } })
      setMessage(`${action === 'in' ? 'तपाईंको चेक इन भयो।' : 'तपाईंको चेक आउट भयो। आजका लागि धन्यवाद।'}${atShop ? '' : ' तपाईं पसलको Wi-Fi मा हुनुहुन्नथ्यो, त्यसैले हेडले स्वीकृत गर्नुपर्छ।'}`)
      await reload()
    } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }
  // Away from the shop Wi-Fi one more tap is needed, so that people connect first.
  const press = (action: 'in' | 'out') => me.atShop && !(action === 'out' && now?.check_out) ? check(action) : setAsk(action)
  const minutes = now ? now.check_out ? minutesWorked(now) : Math.max(0, Math.round((Date.now() - Date.parse(now.check_in)) / 60_000)) : 0
  const free = me.shift === 'off' ? 'आज तपाईंको बिदा हो।' : me.holidays[0]?.day === me.today ? `आज सार्वजनिक बिदा हो: ${me.holidays[0].name}।` : ''
  const shiftText = (shift: Shift | null) => !shift ? 'तालिका बनेको छैन' : shiftWords(shift)
  const late = now ? minutesLate(now, me.shift) : 0
  const leaveToday = me.leave.requests.find((leave) => leave.status === 'approved' && leave.start_date <= me.today && leave.end_date >= me.today)
  const next = me.leave.requests.filter((leave) => ['waiting', 'approved'].includes(leave.status) && leave.end_date >= me.today).slice(-3).reverse()

  return (
    <>
      <AdminHeading title={`नमस्ते ${employee.full_name.split(' ')[0]}`} text={showDay(me.today)} />
      <section className="panel" aria-labelledby="check-title">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 id="check-title" className="text-lg font-semibold">{!now ? 'तपाईंको चेक इन भएको छैन' : now.check_out ? 'तपाईंको चेक आउट भयो' : 'तपाईं काममा हुनुहुन्छ'}</h2>
            {now && <p className="mt-1 text-muted-foreground">भित्र: {showTime(now.check_in)}{now.check_out && `, बाहिर: ${showTime(now.check_out)}`} · {showMinutes(me.hoursPerDay * 60)} मध्ये {showMinutes(minutes)}{late > 0 && ` · ${showMinutes(late)} ढिलो`}</p>}
            {!now && (leaveToday || free) && <p className="mt-1 text-muted-foreground">{leaveToday ? `आज तपाईंको ${leaveToday.half ? 'आधा दिन ' : ''}छुट्टी स्वीकृत छ।` : free}</p>}
            <p className="mt-3 flex items-center gap-2 text-sm">{me.atShop ? <><Wifi className="size-4 text-emerald-700" aria-hidden="true" />तपाईं पसलको Wi-Fi मा हुनुहुन्छ</> : <><WifiOff className="size-4 text-amber-800" aria-hidden="true" />{me.shopReady ? 'तपाईं पसलको Wi-Fi मा हुनुहुन्न' : 'एडमिनले पसलको Wi-Fi अझै सेभ गरेको छैन'}</>}</p>
          </div>
          {now && <StatusTag status={now.status} />}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {!now && <button type="button" disabled={busy} onClick={() => press('in')} className="btn btn-primary min-h-14 px-8 text-base"><LogIn className="size-5" aria-hidden="true" />{busy ? 'सेभ हुँदैछ…' : 'चेक इन'}</button>}
          {now && now.status !== 'rejected' && <button type="button" disabled={busy} onClick={() => press('out')} className={`btn ${now.check_out ? 'btn-outline' : 'btn-primary min-h-14 px-8 text-base'}`}><LogOut className="size-5" aria-hidden="true" />{busy ? 'सेभ हुँदैछ…' : now.check_out ? 'अझै काम गरेँ: फेरि चेक आउट' : 'चेक आउट'}</button>}
        </div>
        {ask && <div className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-medium">{!me.atShop ? `फोन पसलको Wi-Fi (${SHOP_WIFI}) मा जोड्नुहोस् र मोबाइल डाटा बन्द गर्नुहोस्। त्यसपछि “फेरि हेर्नुहोस्” थिच्नुहोस्। Wi-Fi बिना गरे हेडले स्वीकृत गर्नुपर्छ।` : 'तपाईंको चेक आउट समय अहिलेको हुनेछ।'}</p>
          <div className="mt-3 flex flex-wrap gap-2">{!me.atShop && <button type="button" disabled={busy} onClick={() => { setAsk(''); reload() }} className="btn btn-primary btn-small">फेरि हेर्नुहोस्</button>}<button type="button" disabled={busy} onClick={() => check(ask)} className="btn btn-outline btn-small">{me.atShop ? 'हो, फेरि चेक आउट' : `Wi-Fi बिना चेक ${ask === 'in' ? 'इन' : 'आउट'}`}</button></div>
        </div>}
        {now?.status === 'rejected' && <p className="note-error mt-4">तपाईंको चेक इन स्वीकृत भएन{now.decided_by ? ` (${now.decided_by})` : ''}। कृपया हेडसँग कुरा गर्नुहोस्।</p>}
        {message && <p role="status" className="note-ok mt-4">{message}</p>}
        {error && <p role="alert" className="note-error mt-4">{error}</p>}
      </section>

      <PhoneAlerts quiet />

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <section className="panel">
          <h2 className="text-lg font-semibold">मेरो छुट्टी</h2>
          {!next.length && <p className="mt-3 text-muted-foreground">कुनै छुट्टी छैन।</p>}
          {next.length > 0 && <ul className="mt-3 space-y-3 text-sm">{next.map((leave) => <li key={leave.id} className="flex flex-wrap items-center justify-between gap-2"><span>{showDates(leave.start_date, leave.end_date)}</span><StatusTag status={leave.status} /></li>)}</ul>}
          {(me.collected.saved !== 0 || me.collected.used > 0) && <p className="mt-3 text-sm">जम्मा भएको बिदा: अझै <b>{showDays(me.collected.left)}</b> लिन मिल्छ</p>}
          <Link href="/staff/leave" className="btn btn-outline mt-5">छुट्टी माग्नुहोस्</Link>
        </section>
        {employee.part_time && <section className="panel">
          <h2 className="text-lg font-semibold">सामान</h2>
          <p className="mt-3 text-muted-foreground">वेबसाइटमा नभएका फोटो थप्नुहोस् र सामानको विवरण मिलाउनुहोस्।</p>
          <a href="/admin/products?show=no-photo" className="btn btn-outline mt-5">सामान खोल्नुहोस्</a>
        </section>}
        {<section className="panel">
          <h2 className="text-lg font-semibold">मेरो ड्युटी</h2>
          <dl className="mt-3 space-y-2">{([['आज', me.shift], ['भोलि', me.tomorrow]] as const).map(([label, shift]) => <div key={label} className="flex justify-between gap-4"><dt className="text-muted-foreground">{label}</dt><dd className="text-right font-semibold">{shiftText(shift)}</dd></div>)}</dl>
          {me.nextWeek.wishesOpen && <p className="mt-4 text-sm text-muted-foreground">कृपया अर्को हप्ताको इच्छा शुक्रबार बेलुका ८ बजेभित्र पठाउनुहोस्।</p>}
          <div className="mt-5 flex flex-wrap gap-2"><Link href={me.nextWeek.ready ? `/staff/schedule?week=${me.nextWeek.week}` : '/staff/schedule'} className="btn btn-outline">{me.nextWeek.ready ? 'अर्को हप्ता हेर्नुहोस्' : 'तालिका हेर्नुहोस्'}</Link>{me.nextWeek.wishesOpen && <Link href="/staff/wishes" className="btn btn-outline">मेरो इच्छा</Link>}</div>
        </section>}
        <section className="panel">
          <h2 className="text-lg font-semibold">मेरो विवरण</h2>
          <dl className="mt-3 space-y-2 text-sm">{([['काम', employee.job_title || '–'], ['तह', `${LEVELS[employee.level]}${employee.part_time ? ', पार्ट-टाइम' : ''}`], ['काम सुरु', showDay(employee.joined_on)], ...(employee.part_time ? [['सधैँको समय', partWords(employee)] as const] : [['साप्ताहिक बिदा', employee.weekly_rest === false ? 'छैन' : employee.weekly_off === null ? 'तालिका अनुसार' : WEEKDAYS[employee.weekly_off]] as const]), ['मोबाइल', employee.phone ? `+${employee.phone}` : '–'], ['आपतकालीन सम्पर्क', employee.emergency_contact || '–'], ['इमेल', employee.email]] as const).map(([label, value]) => <div key={label} className="flex justify-between gap-4"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-right font-medium">{value}</dd></div>)}</dl>
          <p className="mt-4 text-sm text-muted-foreground">केही गलत छ? सुपर एडमिनलाई भन्नुहोस्।</p>
        </section>
        <section className="panel">
          <h2 className="text-lg font-semibold">आउने सार्वजनिक बिदा</h2>
          {me.holidays.length ? <ul className="mt-3 space-y-2 text-sm">{me.holidays.map((holiday) => <li key={holiday.day} className="flex justify-between gap-4"><span>{holiday.name}</span><span className="shrink-0 text-muted-foreground">{showDay(holiday.day)}</span></li>)}</ul> : <p className="mt-3 text-muted-foreground">अहिले कुनै बिदा राखिएको छैन।</p>}
        </section>
      </div>
    </>
  )
}
