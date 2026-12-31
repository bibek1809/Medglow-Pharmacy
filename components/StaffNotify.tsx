'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { BellRing, Send } from 'lucide-react'
import { AdminHeading } from '@/components/AdminShell'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { StatusTag } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'

type One = { id: string; name: string; phone: boolean; on: boolean; mail: boolean; until: string | null }
type Notice = { id: string; at: string; by: string; text: string; whatsapp: string[]; email: string[]; failed: string[] }
type Data = { mayAll: boolean; maySend: boolean; connected: boolean; link: string; me: One | null; people: One[]; notices: Notice[] }

const SWITCH = 'relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/40 transition-colors before:absolute before:left-1 before:top-1 before:size-5 before:rounded-full before:bg-white before:transition-transform checked:bg-primary checked:before:translate-x-5 disabled:cursor-default disabled:opacity-50'
const when = (at: string) => new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kathmandu' })
const state = (one: One) => !one.on && !one.mail ? 'Gets nothing.' : !one.phone ? 'No mobile number, so no WhatsApp.' : !one.on ? '' : one.until ? `WhatsApp until ${when(one.until)}` : 'Has to send “Start alerts” for today. Gets emails until then.'
const silent = (one: One) => !one.on && !one.mail

export default function StaffNotify() {
  const [data, setData] = useState<Data | null>(null)
  const [words, setWords] = useState(''), [left, setLeft] = useState<string[]>([])
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')
  const load = useCallback(() => adminFetch<Data>('/api/staff/notify').then(setData), [])
  useEffect(() => { load().catch((problem) => setError(errorText(problem))) }, [load])
  // They come back from WhatsApp to this page: show at once that the alerts are on.
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') load().catch(() => undefined) }
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [load])

  async function send<T>(body: unknown) {
    setBusy(true); setError(''); setMessage('')
    try { const answer = await adminFetch<T>('/api/staff/notify', { method: 'POST', body }); await load().catch(() => undefined); return answer } catch (problem) { setError(errorText(problem)); return null } finally { setBusy(false) }
  }
  async function notify(event: FormEvent) {
    event.preventDefault()
    const to = data!.people.filter((one) => !left.includes(one.id) && !silent(one)).map((one) => one.id)
    const answer = await send<{ notice: Notice }>({ action: 'send', to, text: words })
    if (!answer) return
    const { whatsapp, email, failed } = answer.notice
    if (failed.length) setError(`Not sent to ${failed.join(', ')}. Please try again for them.`)
    if (whatsapp.length + email.length) setMessage([whatsapp.length && `Sent on WhatsApp to ${whatsapp.join(', ')}.`, email.length && `Sent by email to ${email.join(', ')}.`].filter(Boolean).join(' '))
    if (failed.length) setLeft(data!.people.filter((one) => !failed.includes(one.name)).map((one) => one.id))
    else setWords('')
  }

  const me = data?.me, chosen = data ? data.people.filter((one) => !left.includes(one.id) && !silent(one)).length : 0
  return (
    <>
      <AdminHeading title="Notifications" text="New orders and messages for the team, by email and on WhatsApp." />
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {!data && !error && <p className="text-muted-foreground">Loading…</p>}
      {data && !data.connected && <p className="mb-4 rounded-xl bg-amber-50 p-3.5 text-sm text-amber-950">WhatsApp is not connected yet. Until then everything goes out by email.</p>}
      
      {me && <section className="panel mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">My notifications</h2><p className="text-sm text-muted-foreground">New orders and messages for the team.{!me.phone && ' Your mobile number is missing. The super admin can add it under Staff.'}{!data.mayAll && ' Only a head or an admin can switch them on or off.'}</p></div><div className="flex gap-2"><StatusTag status={me.mail ? 'approved' : 'info'}>Email {me.mail ? 'on' : 'off'}</StatusTag><StatusTag status={me.on ? 'approved' : 'info'}>WhatsApp {me.on ? 'on' : 'off'}</StatusTag></div></div>
        {me.on && data.connected && <div className="mt-4 border-t border-border pt-4">
          {me.until ? <p className="flex items-center gap-2 text-sm"><BellRing className="size-4 text-emerald-700" aria-hidden="true" />Your alerts are on until {when(me.until)}.</p> : <p className="text-sm">Send “Start alerts” to our alert number once a day, for example when you check in. WhatsApp lets us write to you for 24 hours after that.</p>}
          <a href={data.link} target="_blank" rel="noopener noreferrer" className={`btn mt-3 ${me.until ? 'btn-outline' : 'btn-primary'}`}><WhatsAppIcon className="size-4" />{me.until ? 'Start the 24 hours again' : 'Start alerts for today'}</a>
        </div>}
      </section>}

      {data?.mayAll && <div className="grid items-start gap-4 lg:grid-cols-2">
        {!data.maySend ? <p className="panel text-sm">This login is open on the shop computer, so it can switch people here but not send a notification. A head and the super admin send them with their own login.</p> : <form onSubmit={notify} className="panel">
          <h2 className="text-lg font-semibold">Send notification</h2>
          <label className="label mt-3">Message<textarea required rows={5} maxLength={700} value={words} onChange={(event) => setWords(event.target.value)} className="field" /></label>
          <fieldset className="mt-4"><legend className="text-sm font-medium">Send to</legend><div className="mt-2 flex flex-wrap gap-2">{data.people.map((one) => <label key={one.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm"><input type="checkbox" disabled={silent(one)} checked={!left.includes(one.id) && !silent(one)} onChange={(event) => setLeft((old) => event.target.checked ? old.filter((id) => id !== one.id) : [...old, one.id])} className="size-4 accent-primary" />{one.name}{silent(one) ? ' (off)' : ''}</label>)}</div></fieldset>
          <button type="submit" disabled={busy || !chosen || !words.trim()} className="btn btn-primary mt-5"><Send className="size-4" aria-hidden="true" />{busy ? 'Sending…' : `Send to ${chosen} ${chosen === 1 ? 'person' : 'people'}`}</button>
        </form>}
        <section className="panel">
          <h2 className="text-lg font-semibold">Who gets what</h2>
          <p className="mt-1 text-sm text-muted-foreground">Choose email, WhatsApp on the mobile, or both for each person. Only a head or an admin can change this.</p>
          <ul className="mt-3 divide-y divide-border">{data.people.map((one) => <li key={one.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"><p className="min-w-0 flex-1 basis-40"><span className="block font-medium">{one.name}</span><span className="text-sm text-muted-foreground">{state(one)}</span></p><div className="flex gap-4">{([['mail', 'Email', one.mail, false], ['whatsapp', 'WhatsApp', one.on, !one.phone && !one.on]] as const).map(([way, label, on, off]) => <label key={way} className="flex min-h-11 cursor-pointer flex-col items-center gap-1 text-xs text-muted-foreground">{label}<input type="checkbox" role="switch" aria-label={`${label} for ${one.name}`} disabled={busy || off} checked={on} onChange={(event) => send({ action: 'switch', id: one.id, way, on: event.target.checked })} className={SWITCH} /></label>)}</div></li>)}</ul>
        </section>
        {data.notices.length > 0 && <section className="panel lg:col-span-2">
          <h2 className="text-lg font-semibold">Sent in the last 30 days</h2>
          <ul className="mt-3 divide-y divide-border">{data.notices.map((one) => <li key={one.id} className="py-3 text-sm"><p className="whitespace-pre-line break-words">{one.text}</p><p className="mt-1.5 flex flex-wrap items-center gap-2 text-muted-foreground">{one.by}, {when(one.at)}{one.whatsapp.length > 0 && <StatusTag status="approved">WhatsApp: {one.whatsapp.length}</StatusTag>}{one.email.length > 0 && <StatusTag status="info">Email: {one.email.length}</StatusTag>}{one.failed.length > 0 && <StatusTag status="rejected">Not sent: {one.failed.length}</StatusTag>}</p></li>)}</ul>
        </section>}
      </div>}
    </>
  )
}
