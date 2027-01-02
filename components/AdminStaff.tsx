'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { UserPlus, Wifi } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { StatusTag } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { isHours, LEVELS, PART_DAYS, PART_HOURS, partUsual, partWords, SHOP_WIFI, showDay, showDays, WEEKDAYS, type Employee, type Holiday, type Level, type StaffSettings } from '@/lib/staff-types'

type Row = Employee & { lastLogin: string | null; collected: { saved: number; used: number; waiting: number; left: number; hand: number } }
type Data = { employees: Row[]; logins: { email: string; name: string }[]; settings: StaffSettings; today: string; canChangeRoles: boolean }
type Form = { id?: string; email: string; full_name: string; phone: string; address: string; emergency_contact: string; job_title: string; level: Level; joined_on: string; weekly_off: number | null; annual_leave: number; sick_leave: number; on_probation: boolean; part_time: boolean; weekly_rest: boolean; part_hours: string; collected_by_hand?: number }

const SWITCH = 'relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/40 transition-colors before:absolute before:left-1 before:top-1 before:size-5 before:rounded-full before:bg-white before:transition-transform checked:bg-primary checked:before:translate-x-5'
const LEVEL_HELP: Record<Level, string> = { head: 'Approves leave and makes the schedule', senior: 'Can enter the wishes of associates', associate: 'Own page, and looks at the website section' }

export default function AdminStaff() {
  const [data, setData] = useState<Data | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [askId, setAskId] = useState('')
  const load = useCallback(() => adminFetch<Data>('/api/admin/staff').then(setData), [])
  useEffect(() => { load().catch((problem) => setError(errorText(problem))) }, [load])

  async function send(method: 'POST' | 'PATCH' | 'DELETE', body: unknown, done: string | ((answer: { mailed?: boolean }) => string)) {
    setBusy(true); setError(''); setMessage('')
    try { const answer = await adminFetch<{ mailed?: boolean }>('/api/admin/staff', { method, body }); await load(); setMessage(typeof done === 'string' ? done : done(answer)); return true } catch (problem) { setError(errorText(problem)); return false } finally { setBusy(false); setAskId('') }
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    const wasPartTime = !!data?.employees.find((row) => row.id === form?.id)?.part_time
    if (form && await send(form.id ? 'PATCH' : 'POST', form, form.id ? (wasPartTime !== form.part_time ? (form.part_time ? `${form.full_name} works part-time now, with their own hours from tomorrow. Please check who has their shifts.` : `${form.full_name} is full-time again. The next weeks get a row for them. For this week, please choose the shifts in the schedule.`) : 'The details are saved.') : ({ mailed }) => `${form.full_name} is on the staff list. ${mailed ? `A welcome email with the sign-in link went to ${form.email}.` : `The welcome email could not be sent. Please tell them to sign in on the website with Google (${form.email}).`}`)) setForm(null)
  }
  const add = () => data && setForm({ email: '', full_name: '', phone: '', address: '', emergency_contact: '', job_title: '', level: 'associate', joined_on: data.today, weekly_off: 6, annual_leave: data.settings.annual_leave, sick_leave: data.settings.sick_leave, on_probation: false, part_time: false, weekly_rest: true, part_hours: PART_HOURS })
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((old) => old && { ...old, [key]: value })
  const chooseEmail = (email: string) => { const login = data?.logins.find((item) => item.email === email.trim().toLowerCase()); setForm((old) => old && { ...old, email, full_name: old.full_name || login?.name || '' }) }

  return (
    <>
      <AdminHeading title="Staff" text="Everybody here has a staff page with check-in, schedule and leave.">{!form && data?.canChangeRoles && <button type="button" onClick={add} className="btn btn-primary"><UserPlus className="size-4" aria-hidden="true" />Add employee</button>}</AdminHeading>
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {form && <form onSubmit={save} className="panel mb-6">
        <h2 className="text-lg font-semibold">{form.id ? form.full_name : 'New employee'}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="label">Google email<input required type="email" list="logins" disabled={!!form.id} maxLength={254} autoComplete="off" value={form.email} onChange={(event) => chooseEmail(event.target.value)} className="field disabled:opacity-60" /><datalist id="logins">{data?.logins.map((login) => <option key={login.email} value={login.email}>{login.name}</option>)}</datalist>{!form.id && <span className="mt-1 block text-xs font-normal text-muted-foreground">Type a few letters to choose somebody who already signed in, or write a new email.</span>}</label>
          <label className="label">Full name<input required minLength={2} maxLength={80} value={form.full_name} onChange={(event) => set('full_name', event.target.value)} className="field" /></label>
          <label className="label">Type<select value={form.level} onChange={(event) => { const level = event.target.value as Level; setForm({ ...form, level, part_time: level !== 'head' && form.part_time, weekly_off: level === 'head' || !form.weekly_rest ? null : form.weekly_off ?? 6 }) }} className="field">{Object.entries(LEVELS).map(([value, label]) => <option key={value} value={value}>{label}: {LEVEL_HELP[value as Level]}</option>)}</select></label>
          <label className="label">Job<input maxLength={80} placeholder="Pharmacist" value={form.job_title} onChange={(event) => set('job_title', event.target.value)} className="field" /></label>
          <label className="label">Mobile<input type="tel" maxLength={20} value={form.phone} onChange={(event) => set('phone', event.target.value)} className="field" /></label>
          <label className="label">First working day<input required type="date" value={form.joined_on} onChange={(event) => set('joined_on', event.target.value)} className="field" /></label>
          {form.level !== 'head' && <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-3 text-sm sm:col-span-2"><span><span className="block font-medium">Part-time</span><span className="text-muted-foreground">Has own hours in the weekly schedule, and no shifts or wishes. Can also add product photos and change product details, but not prices.</span></span><input type="checkbox" role="switch" checked={form.part_time} onChange={(event) => set('part_time', event.target.checked)} className={SWITCH} /></label>}
          {form.part_time && <PartWeek value={form.part_hours} onChange={(hours) => set('part_hours', hours)} />}
          {form.id && !form.part_time && <label className="label">Collected days, added by hand<input type="number" step={0.5} min={-100} max={100} value={form.collected_by_hand ?? 0} onChange={(event) => set('collected_by_hand', Number(event.target.value))} className="field" /><span className="mt-1 block text-xs font-normal text-muted-foreground">For days from before the website counted them. Write a minus to take days away.</span></label>}
          {!form.part_time && <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-3 text-sm sm:col-span-2"><span><span className="block font-medium">Gets a weekly day off</span><span className="text-muted-foreground">{form.weekly_rest ? 'The schedule gives one free day every week.' : 'Works all 7 days, every week. No day is collected for it. For only one week, use “No day off” in the schedule instead: that day is collected.'}</span></span><input type="checkbox" role="switch" checked={form.weekly_rest} onChange={(event) => setForm({ ...form, weekly_rest: event.target.checked, weekly_off: event.target.checked && form.level !== 'head' ? form.weekly_off ?? 6 : null })} className={SWITCH} /></label>}
          {form.part_time || !form.weekly_rest ? null : form.level === 'head' ? <p className="self-end rounded-xl bg-muted p-3 text-sm text-muted-foreground">A head gets a weekly day off when there are at least 2 other employees who are not on probation: Saturday or Sunday, if there is no other wish.</p> : <label className="label">Usual day off<select value={form.weekly_off ?? 6} onChange={(event) => set('weekly_off', Number(event.target.value))} className="field">{WEEKDAYS.map((name, index) => <option key={name} value={index}>{name}</option>)}</select><span className="mt-1 block text-xs font-normal text-muted-foreground">The weekly schedule can give another day.</span></label>}
          {form.level === 'associate' && !form.part_time && <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-3 text-sm sm:col-span-2"><span><span className="block font-medium">In probation</span><span className="text-muted-foreground">The schedule never leaves them alone in a shift. Switch it off when the probation time is over.</span></span><input type="checkbox" role="switch" checked={form.on_probation} onChange={(event) => set('on_probation', event.target.checked)} className={SWITCH} /></label>}
          <label className="label">Address<input maxLength={200} value={form.address} onChange={(event) => set('address', event.target.value)} className="field" /></label>
          <label className="label">Emergency contact<input maxLength={120} placeholder="Name and mobile" value={form.emergency_contact} onChange={(event) => set('emergency_contact', event.target.value)} className="field" /></label>
        </div>
        <div className="mt-5 flex flex-wrap gap-3"><button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : form.id ? 'Save' : 'Add to staff'}</button><button type="button" onClick={() => setForm(null)} className="btn btn-outline">Cancel</button></div>
      </form>}
      {!data && !error && <p className="text-muted-foreground">Loading…</p>}
      {data && !data.employees.length && !form && <AdminEmpty>Nobody is on the staff list yet.{data.canChangeRoles ? ' Press Add employee.' : ' The super admin adds employees.'}</AdminEmpty>}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {data?.employees.map((row) => <li key={row.id} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0"><p className="font-medium">{row.full_name} <span className="ml-1"><StatusTag status="info">{LEVELS[row.level]}</StatusTag></span>{row.part_time && <span className="ml-1"><StatusTag status="info">Part-time</StatusTag></span>}{row.on_probation && <span className="ml-1"><StatusTag status="waiting">Probation</StatusTag></span>}{!row.is_active && <span className="ml-1"><StatusTag status="cancelled">Left</StatusTag></span>}</p><p className="break-words text-sm text-muted-foreground">{[row.job_title, row.email, row.phone && `+${row.phone}`, row.part_time ? partWords(row) : row.weekly_rest === false ? 'No weekly day off' : row.level === 'head' ? '' : row.weekly_off === null ? 'No weekly day off' : `${WEEKDAYS[row.weekly_off]} off`, row.lastLogin ? '' : 'Has not signed in yet'].filter(Boolean).join(' · ')}</p></div>
            {data.canChangeRoles && askId !== row.id && <div className="flex gap-2"><button type="button" onClick={() => { setForm({ ...row, weekly_rest: row.weekly_rest !== false && (row.level === 'head' || row.part_time || row.weekly_off !== null), collected_by_hand: row.collected.hand }); setMessage(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="btn btn-outline btn-small">Edit</button><button type="button" onClick={() => setAskId(row.id)} className="btn btn-danger btn-small">Remove</button></div>}
          </div>
          {askId === row.id && <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-950"><p className="font-medium">Remove {row.full_name} forever? Their place in all schedules, check-ins, leave, wishes and staff details are deleted. You cannot undo this.</p><p className="mt-1">If you need their attendance, for example for the last salary, write it down first. Nobody else&apos;s days change.</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => send('DELETE', { id: row.id }, `${row.full_name} is removed everywhere. Please check the schedule of this week and the next one: their shifts are empty now.`)} className="btn btn-small bg-red-700 text-white hover:bg-red-800">Yes, delete everything</button><button type="button" onClick={() => setAskId('')} className="btn btn-outline btn-small">Keep</button></div></div>}
        </li>)}
      </ul>
      {data && data.employees.some((row) => !row.part_time) && <section className="panel mt-6" aria-labelledby="collected-title">
        <h2 id="collected-title" className="text-lg font-semibold">Collected days off</h2>
        <p className="mt-1 text-sm text-muted-foreground">A weekly day off that somebody worked is saved here when the week is over. They can use several together with a leave request.</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[26rem] text-sm"><thead><tr className="border-b border-border text-left text-muted-foreground"><th scope="col" className="py-2 pr-3 font-medium">Name</th>{['Collected', 'Used', 'Asked for', 'To use'].map((title) => <th key={title} scope="col" className="px-2 py-2 text-right font-medium">{title}</th>)}</tr></thead>
          <tbody>{data.employees.filter((row) => !row.part_time || row.collected.saved !== 0).map(({ id, full_name, collected }) => <tr key={id} className="border-b border-border last:border-0"><th scope="row" className="py-2.5 pr-3 text-left font-medium">{full_name}</th>{[collected.saved, collected.used, collected.waiting].map((count, index) => <td key={index} className="px-2 py-2.5 text-right tabular-nums">{count}</td>)}<td className="px-2 py-2.5 text-right font-semibold tabular-nums">{showDays(collected.left)}</td></tr>)}</tbody></table></div>
      </section>}
      {data && !data.canChangeRoles && <p className="mt-4 text-sm text-muted-foreground">Only the super admin can change staff, the shop Wi-Fi, the working hours and holidays. This login can change the schedule and the wishes.</p>}
      <StaffRules onError={setError} />
    </>
  )
}

/** The usual week of somebody part-time: a tick and the hours for each day. */
function PartWeek({ value, onChange }: { value: string; onChange: (hours: string) => void }) {
  const week = value.split(','), work = week.filter((shift) => shift !== 'off').length
  const change = (index: number, shift: string) => onChange(week.map((old, at) => at === index ? shift : old).join())
  return (
    <fieldset className="rounded-xl border border-border p-3 text-sm sm:col-span-2"><legend className="px-1 font-medium">Working days and hours</legend>
      <p className="text-muted-foreground">Tick the days when they work, at most {PART_DAYS}. One week can still be different: change it in the schedule.</p>
      <ul className="mt-2 divide-y divide-border">{WEEKDAYS.map((name, index) => {
        const shift = week[index], on = shift !== 'off'
        return <li key={name} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
          <label className={`flex min-h-11 w-32 items-center gap-2.5 ${!on && work >= PART_DAYS ? 'text-muted-foreground' : 'cursor-pointer'}`}><input type="checkbox" checked={on} disabled={!on && work >= PART_DAYS} onChange={(event) => change(index, event.target.checked ? partUsual(index) : 'off')} className="size-5 accent-primary" />{name}</label>
          {on ? <span className="flex items-center gap-2">{([0, 6] as const).map((at) => <span key={at} className="flex items-center gap-2">{at > 0 && 'to'}<input type="time" required step={900} aria-label={`${name}, ${at ? 'until' : 'from'}`} value={shift.slice(at, at + 5)} onChange={(event) => { const time = event.target.value; if (time) change(index, at ? `${shift.slice(0, 5)}-${time}` : `${time}-${shift.slice(6)}`) }} className="field !mt-0 !w-32" /></span>)}</span> : <span className="text-muted-foreground">Day off</span>}
          {on && !isHours(shift) && <span role="alert" className="text-destructive">The end must be later than the start.</span>}
        </li>
      })}</ul>
      {!work && <p role="alert" className="mt-2 text-destructive">Tick at least one day.</p>}
    </fieldset>
  )
}

function StaffRules({ onError }: { onError: (text: string) => void }) {
  type Rules = { settings?: StaffSettings; atShop?: boolean; holidays: (Holiday & { nepali: string })[] }
  const [data, setData] = useState<Rules | null>(null)
  const [holiday, setHoliday] = useState({ day: '', name: '' })
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => adminFetch<Rules>('/api/admin/staff/settings').then(setData), [])
  useEffect(() => { load().catch(() => undefined) }, [load])
  async function send(body: unknown) {
    setBusy(true); onError('')
    try { await adminFetch('/api/admin/staff/settings', { method: 'PUT', body }); await load(); return true } catch (problem) { onError(errorText(problem)); window.scrollTo({ top: 0, behavior: 'smooth' }); return false } finally { setBusy(false) }
  }
  if (!data) return null
  const { settings } = data
  // Without the settings this is the admin login on the shop computer: it only looks at the holidays.
  if (!settings) return data.holidays.length ? <section className="panel mt-9"><h2 className="text-lg font-semibold">Public holidays</h2><ul className="mt-3 divide-y divide-border text-sm">{data.holidays.map((row) => <li key={row.day} className="py-2"><span className="font-medium">{row.name}</span> <span className="text-muted-foreground">{showDay(row.day)} · {row.nepali}</span></li>)}</ul></section> : null
  return (
    <div className="mt-9 grid gap-4 lg:grid-cols-2">
      <section className="panel">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Wifi className="size-5 text-primary" aria-hidden="true" />Shop Wi-Fi</h2>
        <p className="mt-2 text-sm text-muted-foreground">Check-ins from this internet connection are approved by themselves. Open this page on the shop Wi-Fi ({SHOP_WIFI}), with mobile data off, and press the button. Do it again when check-ins at the shop start waiting for approval: the internet company has changed the address.</p>
        {data.atShop ? <p className="note-ok mt-4">You are on the shop Wi-Fi now.</p> : <button type="button" disabled={busy} onClick={() => send({ action: 'network-add' })} className="btn btn-primary mt-4">This is the shop Wi-Fi</button>}
        <ul className="mt-4 space-y-2 text-sm empty:hidden">{settings.shop_networks.map((network) => <li key={network.address} className="flex flex-wrap items-center justify-between gap-2"><span>{network.address} <span className="text-muted-foreground">since {showDay(network.saved_at.slice(0, 10))}</span></span><button type="button" disabled={busy} onClick={() => send({ action: 'network-remove', address: network.address })} className="btn btn-outline btn-small">Remove</button></li>)}</ul>
      </section>
      <section className="panel">
        <h2 className="text-lg font-semibold">Rules</h2>
        <form key={JSON.stringify(settings.hours_per_day)} onSubmit={(event) => { event.preventDefault(); const values = new FormData(event.currentTarget); send({ action: 'rules', hours_per_day: values.get('hours') }) }} className="mt-3 space-y-3">
          <label className="label">Hours a day<input name="hours" type="number" min={1} max={16} step={0.5} defaultValue={settings.hours_per_day} className="field" /></label>
          <button type="submit" disabled={busy} className="btn btn-outline">Save rules</button>
        </form>
      </section>
      <section className="panel lg:col-span-2">
        <h2 className="text-lg font-semibold">Public holidays</h2>
        <p className="mt-1 text-sm text-muted-foreground">Nobody is absent on these days. Work on them counts as overtime.</p>
        <form onSubmit={async (event) => { event.preventDefault(); if (await send({ action: 'holiday-add', ...holiday })) setHoliday({ day: '', name: '' }) }} className="mt-4 flex flex-wrap items-end gap-3"><label className="label">Day<input required type="date" value={holiday.day} onChange={(event) => setHoliday({ ...holiday, day: event.target.value })} className="field" /></label><label className="label min-w-0 flex-1 basis-48">Name<input required maxLength={80} value={holiday.name} onChange={(event) => setHoliday({ ...holiday, name: event.target.value })} className="field" /></label><button type="submit" disabled={busy} className="btn btn-primary">Add holiday</button></form>
        <ul className="mt-4 divide-y divide-border text-sm">{data.holidays.map((row) => <li key={row.day} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-medium">{row.name}</span> <span className="text-muted-foreground">{showDay(row.day)} · {row.nepali}</span></span><button type="button" disabled={busy} onClick={() => send({ action: 'holiday-remove', day: row.day })} className="btn btn-outline btn-small">Remove</button></li>)}</ul>
      </section>
    </div>
  )
}
