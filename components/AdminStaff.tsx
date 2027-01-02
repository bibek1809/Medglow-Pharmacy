'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { UserPlus, Wifi } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { StatusTag } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { isDay, isHours, isPartWeek, LEVELS, PART_DAYS, PART_HOURS, partUsual, partWords, np, PROBATION, SHOP_WIFI, showDay, showDays, WEEKDAYS, type Employee, type Holiday, type Level, type StaffSettings } from '@/lib/staff-types'

type Row = Employee & { lastLogin: string | null; collected: { saved: number; used: number; waiting: number; left: number; hand: number } }
type Data = { employees: Row[]; logins: { email: string; name: string }[]; settings: StaffSettings; today: string; canChangeRoles: boolean }
type Form = { id?: string; email: string; full_name: string; phone: string; address: string; emergency_contact: string; job_title: string; level: Level; joined_on: string; weekly_off: number | null; annual_leave: number; sick_leave: number; on_probation: boolean; part_time: boolean; weekly_rest: boolean; part_hours: string; collected_by_hand?: number }

const SWITCH = 'relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/40 transition-colors before:absolute before:left-1 before:top-1 before:size-5 before:rounded-full before:bg-white before:transition-transform checked:bg-primary checked:before:translate-x-5'
const LEVEL_HELP: Record<Level, string> = { head: 'छुट्टी स्वीकृत गर्छ र तालिका बनाउँछ', senior: 'एसोसिएटका इच्छा भर्न सक्छ', associate: 'आफ्नो पृष्ठ, र वेबसाइट हेर्न मिल्छ' }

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
    if (form && await send(form.id ? 'PATCH' : 'POST', form, form.id ? (wasPartTime !== form.part_time ? (form.part_time ? `${form.full_name} भोलिदेखि आफ्नै समयमा पार्ट-टाइम काम गर्नुहुन्छ। उहाँको सिफ्ट कसले लिन्छ, कृपया हेर्नुहोस्।` : `${form.full_name} फेरि फुल-टाइम हुनुभयो। आउने हप्ताको तालिकामा उहाँ थपिनुहुन्छ। यो हप्ताको सिफ्ट कृपया तालिकामा छान्नुहोस्।`) : 'विवरण सेभ भयो।') : ({ mailed }) => `${form.full_name} कर्मचारी सूचीमा थपिनुभयो। ${mailed ? `साइन इन लिंकसहितको स्वागत इमेल ${form.email} मा गयो।` : `स्वागत इमेल पठाउन सकिएन। कृपया उहाँलाई वेबसाइटमा Google (${form.email}) बाट साइन इन गर्न भन्नुहोस्।`}`)) setForm(null)
  }
  const add = () => data && setForm({ email: '', full_name: '', phone: '', address: '', emergency_contact: '', job_title: '', level: 'associate', joined_on: data.today, weekly_off: 6, annual_leave: data.settings.annual_leave, sick_leave: data.settings.sick_leave, on_probation: false, part_time: false, weekly_rest: true, part_hours: PART_HOURS })
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((old) => old && { ...old, [key]: value })
  const chooseEmail = (email: string) => { const login = data?.logins.find((item) => item.email === email.trim().toLowerCase()); setForm((old) => old && { ...old, email, full_name: old.full_name || login?.name || '' }) }

  return (
    <>
      <AdminHeading title="कर्मचारी" text="यहाँका सबैको चेक इन, तालिका र छुट्टीको आफ्नै पृष्ठ हुन्छ।">{!form && data?.canChangeRoles && <button type="button" onClick={add} className="btn btn-primary"><UserPlus className="size-4" aria-hidden="true" />कर्मचारी थप्नुहोस्</button>}</AdminHeading>
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {form && <form onSubmit={save} className="panel mb-6">
        <h2 className="text-lg font-semibold">{form.id ? form.full_name : 'नयाँ कर्मचारी'}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="label">Google इमेल<input required type="email" list="logins" disabled={!!form.id} maxLength={254} autoComplete="off" value={form.email} onChange={(event) => chooseEmail(event.target.value)} className="field disabled:opacity-60" /><datalist id="logins">{data?.logins.map((login) => <option key={login.email} value={login.email}>{login.name}</option>)}</datalist>{!form.id && <span className="mt-1 block text-xs font-normal text-muted-foreground">पहिले साइन इन गरेको व्यक्ति छान्न केही अक्षर टाइप गर्नुहोस्, वा नयाँ इमेल लेख्नुहोस्।</span>}</label>
          <label className="label">पूरा नाम<input required minLength={2} maxLength={80} value={form.full_name} onChange={(event) => set('full_name', event.target.value)} className="field" /></label>
          <label className="label">तह<select value={form.level} onChange={(event) => { const level = event.target.value as Level; setForm({ ...form, level, part_time: level !== 'head' && form.part_time, weekly_off: level === 'head' || !form.weekly_rest ? null : form.weekly_off ?? 6 }) }} className="field">{Object.entries(LEVELS).map(([value, label]) => <option key={value} value={value}>{label}: {LEVEL_HELP[value as Level]}</option>)}</select></label>
          <label className="label">काम<input maxLength={80} placeholder="फर्मासिस्ट" value={form.job_title} onChange={(event) => set('job_title', event.target.value)} className="field" /></label>
          <label className="label">मोबाइल<input type="tel" maxLength={20} value={form.phone} onChange={(event) => set('phone', event.target.value)} className="field" /></label>
          <label className="label">कामको पहिलो दिन<input required type="date" value={form.joined_on} onChange={(event) => set('joined_on', event.target.value)} className="field" />{isDay(form.joined_on) && form.joined_on > '2000' && <span className="mt-1 block text-xs font-normal text-muted-foreground">{showDay(form.joined_on)}</span>}</label>
          {form.level !== 'head' && <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-3 text-sm sm:col-span-2"><span><span className="block font-medium">पार्ट-टाइम</span><span className="text-muted-foreground">तालिकामा आफ्नै समय हुन्छ, सिफ्ट र इच्छा हुँदैन। सामानको फोटो थप्न र विवरण बदल्न पनि मिल्छ, मूल्य मिल्दैन।</span></span><input type="checkbox" role="switch" checked={form.part_time} onChange={(event) => set('part_time', event.target.checked)} className={SWITCH} /></label>}
          {form.part_time && <PartWeek value={form.part_hours} onChange={(hours) => set('part_hours', hours)} />}
          {form.id && !form.part_time && <label className="label">जम्मा बिदा, आफैँ थपेको<input type="number" step={0.5} min={-100} max={100} value={form.collected_by_hand ?? 0} onChange={(event) => set('collected_by_hand', Number(event.target.value))} className="field" /><span className="mt-1 block text-xs font-normal text-muted-foreground">वेबसाइटले गन्न थाल्नुअघिका दिनका लागि। घटाउन माइनस (-) लेख्नुहोस्।</span></label>}
          {!form.part_time && <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-3 text-sm sm:col-span-2"><span><span className="block font-medium">साप्ताहिक बिदा पाउँछ</span><span className="text-muted-foreground">{form.weekly_rest ? 'तालिकामा हरेक हप्ता एक दिन बिदा हुन्छ।' : 'हरेक हप्ता सातै दिन काम हुन्छ, र त्यसको बिदा जम्मा हुँदैन। एउटा हप्ता मात्र भए तालिकामा “बिदा छैन” छान्नुहोस्, त्यो दिन जम्मा हुन्छ।'}</span></span><input type="checkbox" role="switch" checked={form.weekly_rest} onChange={(event) => setForm({ ...form, weekly_rest: event.target.checked, weekly_off: event.target.checked && form.level !== 'head' ? form.weekly_off ?? 6 : null })} className={SWITCH} /></label>}
          {form.part_time || !form.weekly_rest ? null : form.level === 'head' ? <p className="self-end rounded-xl bg-muted p-3 text-sm text-muted-foreground">परीक्षणकाल सकिएका अरू कम्तीमा २ जना कर्मचारी भए हेडले साप्ताहिक बिदा पाउँछ। अर्को इच्छा नभए शनिबार वा आइतबार।</p> : <label className="label">सधैँको बिदा<select value={form.weekly_off ?? 6} onChange={(event) => set('weekly_off', Number(event.target.value))} className="field">{WEEKDAYS.map((name, index) => <option key={name} value={index}>{name}</option>)}</select><span className="mt-1 block text-xs font-normal text-muted-foreground">तालिकामा अर्को दिन पनि पर्न सक्छ।</span></label>}
          {form.level === 'associate' && !form.part_time && <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-border p-3 text-sm sm:col-span-2"><span><span className="block font-medium">{PROBATION}मा</span><span className="text-muted-foreground">तालिकाले उहाँलाई सिफ्टमा एक्लै राख्दैन। परीक्षणकाल सकिएपछि बन्द गर्नुहोस्।</span></span><input type="checkbox" role="switch" checked={form.on_probation} onChange={(event) => set('on_probation', event.target.checked)} className={SWITCH} /></label>}
          <label className="label">ठेगाना<input maxLength={200} value={form.address} onChange={(event) => set('address', event.target.value)} className="field" /></label>
          <label className="label">आपतकालीन सम्पर्क<input maxLength={120} placeholder="नाम र मोबाइल" value={form.emergency_contact} onChange={(event) => set('emergency_contact', event.target.value)} className="field" /></label>
        </div>
        <div className="mt-5 flex flex-wrap gap-3"><button type="submit" disabled={busy || (form.part_time && !isPartWeek(form.part_hours))} className="btn btn-primary">{busy ? 'सेभ हुँदैछ…' : form.id ? 'सेभ गर्नुहोस्' : 'कर्मचारीमा थप्नुहोस्'}</button><button type="button" onClick={() => setForm(null)} className="btn btn-outline">रद्द गर्नुहोस्</button></div>
      </form>}
      {!data && !error && <p className="text-muted-foreground">खुल्दैछ…</p>}
      {data && !data.employees.length && !form && <AdminEmpty>कर्मचारी सूचीमा अझै कोही छैन।{data.canChangeRoles ? ' “कर्मचारी थप्नुहोस्” थिच्नुहोस्।' : ' सुपर एडमिनले कर्मचारी थप्नुहुन्छ।'}</AdminEmpty>}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {data?.employees.map((row) => <li key={row.id} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0"><p className="font-medium">{row.full_name} <span className="ml-1"><StatusTag status="info">{LEVELS[row.level]}</StatusTag></span>{row.part_time && <span className="ml-1"><StatusTag status="info">पार्ट-टाइम</StatusTag></span>}{row.on_probation && <span className="ml-1"><StatusTag status="waiting">{PROBATION}</StatusTag></span>}{!row.is_active && <span className="ml-1"><StatusTag status="cancelled">छोडेको</StatusTag></span>}</p><p className="break-words text-sm text-muted-foreground">{[row.job_title, row.email, row.phone && `+${row.phone}`, row.part_time ? partWords(row) : row.weekly_rest === false ? 'साप्ताहिक बिदा छैन' : row.level === 'head' ? '' : row.weekly_off === null ? 'साप्ताहिक बिदा छैन' : `${WEEKDAYS[row.weekly_off]} बिदा`, row.lastLogin ? '' : 'अझै साइन इन गरेको छैन'].filter(Boolean).join(' · ')}</p></div>
            {data.canChangeRoles && askId !== row.id && <div className="flex gap-2"><button type="button" onClick={() => { setForm({ ...row, weekly_rest: row.weekly_rest !== false && (row.level === 'head' || row.part_time || row.weekly_off !== null), collected_by_hand: row.collected.hand }); setMessage(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }} className="btn btn-outline btn-small">बदल्नुहोस्</button><button type="button" onClick={() => setAskId(row.id)} className="btn btn-danger btn-small">हटाउनुहोस्</button></div>}
          </div>
          {askId === row.id && <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-950"><p className="font-medium">{row.full_name} लाई सधैँका लागि हटाउने? सबै तालिका, चेक इन, छुट्टी, इच्छा र विवरणबाट मेटिन्छ। यो फिर्ता गर्न मिल्दैन।</p><p className="mt-1">अन्तिम तलबका लागि हाजिरी चाहिए पहिला टिप्नुहोस्। अरू कसैको दिन बदलिँदैन।</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => send('DELETE', { id: row.id }, `${row.full_name} लाई सबै ठाउँबाट हटाइयो।${row.part_time ? '' : ' कृपया यो र अर्को हप्ताको तालिका हेर्नुहोस्: उहाँको सिफ्ट अब खाली छ।'}`)} className="btn btn-small bg-red-700 text-white hover:bg-red-800">हो, सबै मेट्नुहोस्</button><button type="button" onClick={() => setAskId('')} className="btn btn-outline btn-small">राख्नुहोस्</button></div></div>}
        </li>)}
      </ul>
      {data && data.employees.some((row) => !row.part_time) && <section className="panel mt-6" aria-labelledby="collected-title">
        <h2 id="collected-title" className="text-lg font-semibold">जम्मा भएको बिदा</h2>
        <p className="mt-1 text-sm text-muted-foreground">साप्ताहिक बिदामा काम गरे हप्ता सकिएपछि त्यो दिन यहाँ जम्मा हुन्छ। छुट्टी माग्दा धेरै दिन सँगै लिन मिल्छ।</p>
        <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[26rem] text-sm"><thead><tr className="border-b border-border text-left text-muted-foreground"><th scope="col" className="py-2 pr-3 font-medium">नाम</th>{['जम्मा', 'लिएको', 'मागेको', 'बाँकी'].map((title) => <th key={title} scope="col" className="px-2 py-2 text-right font-medium">{title}</th>)}</tr></thead>
          <tbody>{data.employees.filter((row) => !row.part_time || row.collected.saved !== 0).map(({ id, full_name, collected }) => <tr key={id} className="border-b border-border last:border-0"><th scope="row" className="py-2.5 pr-3 text-left font-medium">{full_name}</th>{[collected.saved, collected.used, collected.waiting].map((count, index) => <td key={index} className="px-2 py-2.5 text-right tabular-nums">{np(count)}</td>)}<td className="px-2 py-2.5 text-right font-semibold tabular-nums">{showDays(collected.left)}</td></tr>)}</tbody></table></div>
      </section>}
      {data && !data.canChangeRoles && <p className="mt-4 text-sm text-muted-foreground">कर्मचारी, पसलको Wi-Fi, काम गर्ने समय र सार्वजनिक बिदा सुपर एडमिनले मात्र बदल्न सक्छन्। यो लगइनबाट तालिका र इच्छा बदल्न मिल्छ।</p>}
      <StaffRules onError={setError} />
    </>
  )
}

/** The usual week of somebody part-time: a tick and the hours for each day. */
function PartWeek({ value, onChange }: { value: string; onChange: (hours: string) => void }) {
  const week = value.split(','), work = week.filter((shift) => shift !== 'off').length
  // A day that is free by mistake comes back with the hours it had.
  const hours = useRef<Record<number, string>>({})
  const change = (index: number, shift: string) => { if (week[index] !== 'off') hours.current[index] = week[index]; onChange(week.map((old, at) => at === index ? shift : old).join()) }
  return (
    <fieldset className="rounded-xl border border-border p-3 text-sm sm:col-span-2"><legend className="px-1 font-medium">काम गर्ने दिन र समय</legend>
      <p className="text-muted-foreground">हरेक दिनका लागि “काम” वा “बिदा” छान्नुहोस्। कुनै पनि दिन बिदा हुन सक्छ, तर हप्तामा कम्तीमा एक दिन। यो हरेक हप्ता यस्तै रहन्छ। एउटा हप्ता मात्र फरक भए तालिकामा बदल्नुहोस्।</p>
      <ul className="mt-2 divide-y divide-border">{WEEKDAYS.map((name, index) => {
        const shift = week[index], on = shift !== 'off'
        return <li key={name} className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 py-2">
          <span className="w-20 shrink-0 font-medium">{name}</span>
          <div role="group" aria-label={name} className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">{([[true, 'काम'], [false, 'बिदा']] as const).map(([works, label]) => <button key={label} type="button" aria-pressed={on === works} onClick={() => { if (on !== works) change(index, works ? hours.current[index] || partUsual(index) : 'off') }} className={`min-h-10 rounded-lg px-4 font-medium transition-colors ${on !== works ? 'text-muted-foreground hover:text-foreground' : works ? 'bg-primary text-primary-foreground' : 'bg-accent text-accent-foreground'}`}>{label}</button>)}</div>
          {on && <span className="flex items-center gap-2">{([0, 6] as const).map((at) => <span key={at} className="flex items-center gap-2">{at > 0 && '–'}<input type="time" required step={900} aria-label={`${name}, ${at ? 'कहिलेसम्म' : 'कहिलेदेखि'}`} value={shift.slice(at, at + 5)} onChange={(event) => { const time = event.target.value; if (time) change(index, at ? `${shift.slice(0, 5)}-${time}` : `${time}-${shift.slice(6)}`) }} className="field !mt-0 !w-32" /></span>)}</span>}
          {on && !isHours(shift) && <span role="alert" className="text-destructive">सकिने समय सुरु हुने समयभन्दा पछि हुनुपर्छ।</span>}
        </li>
      })}</ul>
      {work > PART_DAYS && <p role="alert" className="note-error mt-3">सातै दिन काम छ। कृपया एक दिन बिदा छान्नुहोस्।</p>}
      {!work && <p role="alert" className="note-error mt-3">कम्तीमा एक दिन काम छान्नुहोस्।</p>}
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
  if (!settings) return data.holidays.length ? <section className="panel mt-9"><h2 className="text-lg font-semibold">सार्वजनिक बिदा</h2><ul className="mt-3 divide-y divide-border text-sm">{data.holidays.map((row) => <li key={row.day} className="py-2"><span className="font-medium">{row.name}</span> <span className="text-muted-foreground">{showDay(row.day)}</span></li>)}</ul></section> : null
  return (
    <div className="mt-9 grid gap-4 lg:grid-cols-2">
      <section className="panel">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><Wifi className="size-5 text-primary" aria-hidden="true" />पसलको Wi-Fi</h2>
        <p className="mt-2 text-sm text-muted-foreground">यो इन्टरनेटबाट गरेको चेक इन आफैँ स्वीकृत हुन्छ। मोबाइल डाटा बन्द गरेर पसलको Wi-Fi ({SHOP_WIFI}) मा यो पृष्ठ खोल्नुहोस् र बटन थिच्नुहोस्। पसलका चेक इन फेरि स्वीकृतिको पर्खाइमा बस्न थाले फेरि थिच्नुहोस्: इन्टरनेट कम्पनीले ठेगाना बदलेको हुन्छ।</p>
        {data.atShop ? <p className="note-ok mt-4">तपाईं अहिले पसलको Wi-Fi मा हुनुहुन्छ।</p> : <button type="button" disabled={busy} onClick={() => send({ action: 'network-add' })} className="btn btn-primary mt-4">यो पसलको Wi-Fi हो</button>}
        <ul className="mt-4 space-y-2 text-sm empty:hidden">{settings.shop_networks.map((network) => <li key={network.address} className="flex flex-wrap items-center justify-between gap-2"><span>{network.address} <span className="text-muted-foreground">{showDay(network.saved_at.slice(0, 10))} देखि</span></span><button type="button" disabled={busy} onClick={() => send({ action: 'network-remove', address: network.address })} className="btn btn-outline btn-small">हटाउनुहोस्</button></li>)}</ul>
      </section>
      <section className="panel">
        <h2 className="text-lg font-semibold">नियम</h2>
        <form key={JSON.stringify(settings.hours_per_day)} onSubmit={(event) => { event.preventDefault(); const values = new FormData(event.currentTarget); send({ action: 'rules', hours_per_day: values.get('hours') }) }} className="mt-3 space-y-3">
          <label className="label">दिनको काम गर्ने घण्टा<input name="hours" type="number" min={1} max={16} step={0.5} defaultValue={settings.hours_per_day} className="field" /></label>
          <button type="submit" disabled={busy} className="btn btn-outline">नियम सेभ गर्नुहोस्</button>
        </form>
      </section>
      <section className="panel lg:col-span-2">
        <h2 className="text-lg font-semibold">सार्वजनिक बिदा</h2>
        <p className="mt-1 text-sm text-muted-foreground">यी दिनमा कोही अनुपस्थित मानिँदैन। काम गरे ओभरटाइममा गनिन्छ।</p>
        <form onSubmit={async (event) => { event.preventDefault(); if (await send({ action: 'holiday-add', ...holiday })) setHoliday({ day: '', name: '' }) }} className="mt-4 flex flex-wrap items-end gap-3"><label className="label">दिन<input required type="date" value={holiday.day} onChange={(event) => setHoliday({ ...holiday, day: event.target.value })} className="field" /></label><label className="label min-w-0 flex-1 basis-48">नाम<input required maxLength={80} value={holiday.name} onChange={(event) => setHoliday({ ...holiday, name: event.target.value })} className="field" /></label><button type="submit" disabled={busy} className="btn btn-primary">बिदा थप्नुहोस्</button></form>
        <ul className="mt-4 divide-y divide-border text-sm">{data.holidays.map((row) => <li key={row.day} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><span className="font-medium">{row.name}</span> <span className="text-muted-foreground">{showDay(row.day)}</span></span><button type="button" disabled={busy} onClick={() => send({ action: 'holiday-remove', day: row.day })} className="btn btn-outline btn-small">हटाउनुहोस्</button></li>)}</ul>
      </section>
    </div>
  )
}
