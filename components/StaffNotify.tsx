'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { AdminHeading } from '@/components/AdminShell'
import PhoneAlerts from '@/components/PhoneAlerts'
import { StatusTag } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { nepalDay, np, shortDay, showTime } from '@/lib/staff-types'

type One = { id: string; name: string; mail: boolean; push: boolean; device: boolean }
type Notice = { id: string; at: string; by: string; text: string; all?: boolean; phone?: string[]; email?: string[]; failed?: string[]; seen?: { name: string; at: string }[] }
type Data = { mayAll: boolean; maySend: boolean; superAdmin?: boolean; me: One | null; people: One[]; notices: Notice[] }

const SWITCH = 'relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/40 transition-colors before:absolute before:left-1 before:top-1 before:size-5 before:rounded-full before:bg-white before:transition-transform checked:bg-primary checked:before:translate-x-5 disabled:cursor-default disabled:opacity-50'
const when = (at: string) => `${shortDay(nepalDay(at))}, ${showTime(at)}`
const silent = (one: One) => !one.mail && !one.push
const state = (one: One) => silent(one) ? 'अर्डरको सूचना पाउँदैन।' : ''

export default function StaffNotify() {
  const [data, setData] = useState<Data | null>(null)
  const [words, setWords] = useState(''), [left, setLeft] = useState<string[]>([]), [group, setGroup] = useState(true)
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')
  const load = useCallback(() => adminFetch<Data>('/api/staff/notify').then(setData), [])
  useEffect(() => { load().catch((problem) => setError(errorText(problem))) }, [load])

  // The messages are on the screen, so the person has seen them. Each one is told only once.
  const told = useRef(new Set<string>())
  useEffect(() => {
    const ids = (data?.me && document.visibilityState === 'visible' ? data.notices : []).map((one) => one.id).filter((id) => !told.current.has(id))
    if (!ids.length) return
    ids.forEach((id) => told.current.add(id))
    adminFetch('/api/staff/notify', { method: 'POST', body: { action: 'seen', ids } }).catch(() => ids.forEach((id) => told.current.delete(id)))
  }, [data])
  // A notification was tapped while this page was open, or the person comes back to it.
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') load().catch(() => undefined) }
    document.addEventListener('visibilitychange', look); window.addEventListener('focus', look)
    const timer = window.setInterval(look, 60_000)
    return () => { document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look); window.clearInterval(timer) }
  }, [load])

  async function send<T>(body: unknown) {
    setBusy(true); setError(''); setMessage('')
    try { const answer = await adminFetch<T>('/api/staff/notify', { method: 'POST', body }); await load().catch(() => undefined); return answer } catch (problem) { setError(errorText(problem)); return null } finally { setBusy(false) }
  }
  async function notify(event: FormEvent) {
    event.preventDefault()
    const to = data!.people.filter((one) => !left.includes(one.id)).map((one) => one.id)
    const answer = await send<{ notice: Notice }>({ action: 'send', ...(group ? { all: true } : { to }), text: words })
    if (!answer) return
    const { phone = [], email = [], failed = [] } = answer.notice
    if (failed.length) setError(`यिनलाई पठाउन सकिएन: ${failed.join(', ')}। कृपया फेरि प्रयास गर्नुहोस्।`)
    if (phone.length + email.length) setMessage([phone.length && `फोनमा पुग्यो: ${phone.join(', ')}।`, email.length && `इमेलमा पठाइयो: ${email.join(', ')}।`].filter(Boolean).join(' '))
    if (failed.length) { setGroup(false); setLeft(data!.people.filter((one) => !failed.includes(one.name)).map((one) => one.id)) } else setWords('')
  }

  const me = data?.me, chosen = data ? data.people.filter((one) => group || !left.includes(one.id)).length : 0
  return (
    <>
      <AdminHeading title="सूचना" text="नयाँ अर्डर र MedGlow टिमका सन्देश।" />
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {!data && !error && <p className="text-muted-foreground">खुल्दैछ…</p>}
      {(me?.push || data?.superAdmin) && <PhoneAlerts onChange={() => load().catch(() => undefined)} />}
      {me && <section className="panel mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">मेरो अर्डर सूचना</h2><p className="text-sm text-muted-foreground">नयाँ र रद्द भएका अर्डर, र शिविरको बुकिङ।{!data.mayAll && ' हेड वा एडमिनले मात्र खोल्न वा बन्द गर्न सक्छन्।'}</p></div><div className="flex flex-wrap gap-2"><StatusTag status={me.push ? 'approved' : 'info'}>फोन सूचना {me.push ? 'खुला' : 'बन्द'}</StatusTag><StatusTag status={me.mail ? 'approved' : 'info'}>इमेल {me.mail ? 'खुला' : 'बन्द'}</StatusTag></div></div>
        {!me.mail && !silent(me) && <p className="mt-4 border-t border-border pt-4 text-sm">फोनमा सूचना नपुगे तपाईंलाई इमेल आउँछ।</p>}
      </section>}

      {data?.mayAll && <div className="grid items-start gap-4 lg:grid-cols-2">
        {!data.maySend ? <p className="panel text-sm">यो लगइन पसलको कम्प्युटरमा खुला रहन्छ। त्यसैले यहाँ सूचना खोल्न र बन्द गर्न मिल्छ, तर पठाउन मिल्दैन। हेड र सुपर एडमिनले आफ्नै लगइनबाट पठाउनुहुन्छ।</p> : <form onSubmit={notify} className="panel">
          <h2 className="text-lg font-semibold">सूचना पठाउनुहोस्</h2>
          <label className="label mt-3">सन्देश<textarea required rows={5} maxLength={700} value={words} onChange={(event) => setWords(event.target.value)} className="field" /></label>
          <fieldset className="mt-4"><legend className="text-sm font-medium">कसलाई पठाउने</legend><div className="mt-2 flex flex-wrap gap-2">{([[true, 'MedGlow टिम (सबैलाई)'], [false, 'मान्छे छान्नुहोस्']] as const).map(([value, label]) => <label key={label} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm"><input type="radio" name="to" checked={group === value} onChange={() => setGroup(value)} className="size-4 accent-primary" />{label}</label>)}</div>{!group && <div className="mt-3 flex flex-wrap gap-2">{data.people.map((one) => <label key={one.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm"><input type="checkbox" checked={!left.includes(one.id)} onChange={(event) => setLeft((old) => event.target.checked ? old.filter((id) => id !== one.id) : [...old, one.id])} className="size-4 accent-primary" />{one.name}</label>)}</div>}</fieldset>
          <button type="submit" disabled={busy || !chosen || !words.trim()} className="btn btn-primary mt-5"><Send className="size-4" aria-hidden="true" />{busy ? 'पठाउँदैछ…' : `${np(chosen)} जनालाई पठाउनुहोस्`}</button>
        </form>}
        <section className="panel">
          <h2 className="text-lg font-semibold">कसले के पाउँछ</h2>
          <p className="mt-1 text-sm text-muted-foreground">हरेक व्यक्तिका लागि इमेल र फोन सूचना छान्नुहोस्। हेड वा एडमिनले नबदलेसम्म यस्तै रहन्छ। “इमेल” अर्डरका लागि हो। “फोन” मा सबै सूचना आउँछ। फोन सूचना मात्र खुला भएकालाई फोनमा नपुगे इमेल जान्छ।</p>
          <ul className="mt-3 divide-y divide-border">{data.people.map((one) => <li key={one.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"><p className="min-w-0 flex-1 basis-40"><span className="block font-medium">{one.name}</span><span className="text-sm text-muted-foreground">{state(one)}</span></p><div className="flex gap-4">{([['mail', 'इमेल', one.mail, false], ['phone', 'फोन', one.push, false]] as const).map(([way, label, on, off]) => <label key={way} className="flex min-h-11 cursor-pointer flex-col items-center gap-1 text-xs text-muted-foreground">{label}<input type="checkbox" role="switch" aria-label={`${one.name}: ${label}`} disabled={busy || off} checked={on} onChange={(event) => send({ action: 'switch', id: one.id, way, on: event.target.checked })} className={SWITCH} /></label>)}</div></li>)}</ul>
        </section>
      </div>}

      {data && <section className="panel mt-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-lg font-semibold">अरू सूचना</h2><StatusTag status="approved">इमेल सधैँ खुला</StatusTag></div>
        <p className="mt-1 text-sm text-muted-foreground">यी सूचना सबैलाई सधैँ इमेलमा आउँछन्। फोन सूचना खुला भए फोनमा पनि आउँछन्।</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm"><li>MedGlow टिमका सन्देश</li><li>अर्को हप्ताको इच्छा र ड्युटी तालिका</li><li>तपाईंको तालिकामा भएको परिवर्तन र छुट्टीको जवाफ</li><li>छुट्टीका अनुरोध, जवाफ दिने व्यक्तिलाई</li></ul>
        {data.mayAll && data.people.length > 0 && <><h3 className="mt-5 font-medium">फोन सूचना कसकोमा तयार छ</h3><p className="text-sm text-muted-foreground">हरेकले आफ्नो फोनमा एक पटक “सूचना खोल्नुहोस्” थिच्नुपर्छ। नथिचेसम्म वेबसाइटले हरेक दिन सोध्छ।</p><ul className="mt-2 flex flex-wrap gap-2">{data.people.map((one) => <li key={one.id}><StatusTag status={one.device ? 'approved' : 'waiting'}>{one.name}: {one.device ? 'तयार' : 'अझै छैन'}</StatusTag></li>)}</ul></>}
      </section>}

      {data && <section className="panel mt-4">
        <h2 className="text-lg font-semibold">MedGlow टिम</h2>
        <p className="mt-1 text-sm text-muted-foreground">पछिल्लो ३० दिनका टिमका सन्देश।{!data.maySend && ' यहाँ हेड वा सुपर एडमिनले लेख्नुहुन्छ।'}</p>
        {!data.notices.length && <p className="mt-3 text-sm">अझै कुनै सन्देश छैन।</p>}
        {data.notices.length > 0 && <ul className="mt-3 divide-y divide-border">{data.notices.map((one) => <li key={one.id} className="py-3"><p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground"><span className="font-semibold text-foreground">{one.by}</span>{when(one.at)}{!one.all && <StatusTag status="info">सबैलाई होइन</StatusTag>}</p><p className="mt-1 whitespace-pre-line break-words">{one.text}</p>{data.mayAll && <p className="mt-2 flex flex-wrap gap-2">{([['फोन', one.phone, 'approved'], ['इमेल', one.email, 'info'], ['नपुगेको', one.failed, 'rejected']] as const).map(([label, names, colour]) => !!names?.length && <StatusTag key={label} status={colour}>{label}: {np(names.length)}</StatusTag>)}</p>}{data.mayAll && <p className="mt-2 text-sm text-muted-foreground">{one.seen?.length ? `हेर्ने: ${one.seen.map((mark) => `${mark.name} (${when(mark.at)})`).join(', ')}` : 'अझै कसैले हेरेको छैन।'}</p>}</li>)}</ul>}
      </section>}
    </>
  )
}
