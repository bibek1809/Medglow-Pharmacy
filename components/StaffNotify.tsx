'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Send } from 'lucide-react'
import { AdminHeading } from '@/components/AdminShell'
import PhoneAlerts from '@/components/PhoneAlerts'
import { StatusTag } from '@/components/StaffShell'
import { adminFetch, errorText } from '@/lib/admin-client'

type One = { id: string; name: string; mail: boolean; push: boolean; device: boolean }
type Notice = { id: string; at: string; by: string; text: string; all?: boolean; phone?: string[]; group?: boolean; email?: string[]; failed?: string[]; seen?: { name: string; at: string }[] }
type FoundGroup = { id: string; name: string; locked: boolean }
type Data = { mayAll: boolean; maySend: boolean; superAdmin?: boolean; group: { name: string; on: boolean } | null; hasChat: boolean; mayConnect: boolean; me: One | null; people: One[]; notices: Notice[] }

const SWITCH = 'relative h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full bg-muted-foreground/40 transition-colors before:absolute before:left-1 before:top-1 before:size-5 before:rounded-full before:bg-white before:transition-transform checked:bg-primary checked:before:translate-x-5 disabled:cursor-default disabled:opacity-50'
const when = (at: string) => new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kathmandu' })
const silent = (one: One) => !one.mail && !one.push
const state = (one: One) => silent(one) ? 'Gets no order alerts.' : ''

export default function StaffNotify() {
  const [data, setData] = useState<Data | null>(null)
  const [words, setWords] = useState(''), [left, setLeft] = useState<string[]>([]), [group, setGroup] = useState(true), [groups, setGroups] = useState<FoundGroup[] | null>(null)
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
    const { phone = [], group: inGroup, email = [], failed = [] } = answer.notice
    if (failed.length) setError(`Not sent to ${failed.join(', ')}. Please try again for them.`)
    if (phone.length + email.length) setMessage([phone.length && `Sent to the phone of ${phone.join(', ')}.`, inGroup && 'Sent to the Element group.', email.length && `Sent by email to ${email.join(', ')}.`].filter(Boolean).join(' '))
    if (failed.length) { setGroup(false); setLeft(data!.people.filter((one) => !failed.includes(one.name)).map((one) => one.id)) } else setWords('')
  }

  const me = data?.me, chosen = data ? data.people.filter((one) => group || !left.includes(one.id)).length : 0
  return (
    <>
      <AdminHeading title="Notifications" text="New orders and messages for the MedGlow team." />
      {message && <p role="status" className="note-ok mb-4">{message}</p>}
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {!data && !error && <p className="text-muted-foreground">Loading…</p>}
      {(me?.push || data?.superAdmin) && <PhoneAlerts onChange={() => load().catch(() => undefined)} />}
      {me && <section className="panel mb-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">My order alerts</h2><p className="text-sm text-muted-foreground">New and cancelled orders, and camp bookings.{!data.mayAll && ' Only a head or an admin can switch them on or off.'}</p></div><div className="flex flex-wrap gap-2"><StatusTag status={me.push ? 'approved' : 'info'}>Pop-up {me.push ? 'on' : 'off'}</StatusTag><StatusTag status={me.mail ? 'approved' : 'info'}>Email {me.mail ? 'on' : 'off'}</StatusTag></div></div>
        {!me.mail && !silent(me) && <p className="mt-4 border-t border-border pt-4 text-sm">When nothing else reaches you, you get an email.</p>}
      </section>}

      {data?.mayAll && <div className="grid items-start gap-4 lg:grid-cols-2">
        {!data.maySend ? <p className="panel text-sm">This login is open on the shop computer, so it can switch people here but not send a notification. A head and the super admin send them with their own login.</p> : <form onSubmit={notify} className="panel">
          <h2 className="text-lg font-semibold">Send notification</h2>
          <label className="label mt-3">Message<textarea required rows={5} maxLength={700} value={words} onChange={(event) => setWords(event.target.value)} className="field" /></label>
          <fieldset className="mt-4"><legend className="text-sm font-medium">Send to</legend><div className="mt-2 flex flex-wrap gap-2">{([[true, 'MedGlow team (everybody)'], [false, 'Choose people']] as const).map(([value, label]) => <label key={label} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm"><input type="radio" name="to" checked={group === value} onChange={() => setGroup(value)} className="size-4 accent-primary" />{label}</label>)}</div>{!group && <div className="mt-3 flex flex-wrap gap-2">{data.people.map((one) => <label key={one.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border px-3 text-sm"><input type="checkbox" checked={!left.includes(one.id)} onChange={(event) => setLeft((old) => event.target.checked ? old.filter((id) => id !== one.id) : [...old, one.id])} className="size-4 accent-primary" />{one.name}</label>)}</div>}</fieldset>
          <button type="submit" disabled={busy || !chosen || !words.trim()} className="btn btn-primary mt-5"><Send className="size-4" aria-hidden="true" />{busy ? 'Sending…' : `Send to ${chosen} ${chosen === 1 ? 'person' : 'people'}`}</button>
        </form>}
        <section className="panel">
          <h2 className="text-lg font-semibold">Who gets what</h2>
          <p className="mt-1 text-sm text-muted-foreground">Choose email and pop-ups for each person. It stays like this until a head or an admin changes it. “Email” is for orders. “Pop-up” is for everything on the phone. Somebody with only pop-ups gets the email when the pop-up does not reach them.</p>
          <ul className="mt-3 divide-y divide-border">{data.people.map((one) => <li key={one.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3"><p className="min-w-0 flex-1 basis-40"><span className="block font-medium">{one.name}</span><span className="text-sm text-muted-foreground">{state(one)}</span></p><div className="flex gap-4">{([['mail', 'Email', one.mail, false], ['phone', 'Pop-up', one.push, false]] as const).map(([way, label, on, off]) => <label key={way} className="flex min-h-11 cursor-pointer flex-col items-center gap-1 text-xs text-muted-foreground">{label}<input type="checkbox" role="switch" aria-label={`${label} for ${one.name}`} disabled={busy || off} checked={on} onChange={(event) => send({ action: 'switch', id: one.id, way, on: event.target.checked })} className={SWITCH} /></label>)}</div></li>)}</ul>
        </section>
      </div>}

      {data?.mayAll && <section className="panel mt-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1 basis-60"><h2 className="text-lg font-semibold">Element group</h2><p className="mt-1 text-sm text-muted-foreground">New orders, messages for the team and the schedule also come in one group in the Element app. Everything about one order stays in one thread. Names and phone numbers of customers are never in it.</p></div>{data.group && <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">{data.group.on ? 'On' : 'Off'}<input type="checkbox" role="switch" aria-label="Element group" disabled={busy} checked={data.group.on} onChange={(event) => send({ action: 'group-switch', on: event.target.checked })} className={SWITCH} /></label>}</div>
        {data.group && <div className="mt-4 flex flex-wrap items-center gap-2"><p className="mr-2">Connected with <b>{data.group.name}</b></p><button type="button" disabled={busy || !data.group.on} onClick={async () => { if (await send({ action: 'group-test' })) setMessage('The test message is in the Element group.') }} className="btn btn-outline btn-small">Send a test</button>{data.mayConnect && <button type="button" disabled={busy} onClick={() => send({ action: 'group-remove' })} className="btn btn-outline btn-small">Disconnect</button>}</div>}
        {!data.group && !data.mayConnect && <p className="mt-3 text-sm">No group is connected yet. The super admin can do it here.</p>}
        {!data.group && data.mayConnect && !data.hasChat && <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm"><li>Make an Element account for the shop on matrix.org, with a name and a password of its own.</li><li>With this account make a private group “MedGlow team”. Switch <b>encryption off</b> while you make it, because it cannot be switched off later. Then invite everybody.</li><li>Save the name as <b>MATRIX_USER</b> and the password as <b>MATRIX_PASSWORD</b> in Vercel, and publish the website again.</li></ol>}
        {!data.group && data.mayConnect && data.hasChat && <div className="mt-4">{!groups ? <button type="button" disabled={busy} onClick={async () => { const answer = await send<{ groups: FoundGroup[] }>({ action: 'group-list' }); if (answer) setGroups(answer.groups) }} className="btn btn-primary">{busy ? 'Please wait…' : 'Look for the groups'}</button> : !groups.length ? <p className="text-sm">The shop account is in no group yet. Make the group in Element, then <button type="button" onClick={() => setGroups(null)} className="font-medium underline">look again</button>.</p> : <ul className="space-y-2">{groups.map((one) => <li key={one.id} className="flex flex-wrap items-center gap-3"><span className="min-w-0 flex-1 basis-40 break-words font-medium">{one.name}</span>{one.locked ? <span className="text-sm text-muted-foreground">Encryption is on, so the website cannot write here</span> : <button type="button" disabled={busy} onClick={async () => { if (await send({ action: 'group-connect', id: one.id })) { setGroups(null); setMessage('The Element group is connected.') } }} className="btn btn-primary btn-small">Connect</button>}</li>)}</ul>}</div>}
      </section>}

      {data && <section className="panel mt-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><h2 className="text-lg font-semibold">Other notifications</h2><StatusTag status="approved">Email always on</StatusTag></div>
        <p className="mt-1 text-sm text-muted-foreground">These always come by email, for everybody. They also pop up on the phone when the pop-up switch is on.</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm"><li>Messages for the MedGlow team</li><li>Wishes for next week and the work schedule (full-time staff)</li><li>Changes of your schedule, and the answer to your leave</li><li>Leave requests, for the person who answers them</li></ul>
        {data.mayAll && data.people.length > 0 && <><h3 className="mt-5 font-medium">Who gets the pop-ups</h3><p className="text-sm text-muted-foreground">Each person has to press “Turn on notifications” once on their own phone. The website asks them every day until they do.</p><ul className="mt-2 flex flex-wrap gap-2">{data.people.map((one) => <li key={one.id}><StatusTag status={one.device ? 'approved' : 'waiting'}>{one.name}: {one.device ? 'ready' : 'not yet'}</StatusTag></li>)}</ul></>}
      </section>}

      {data && <section className="panel mt-4">
        <h2 className="text-lg font-semibold">MedGlow team</h2>
        <p className="mt-1 text-sm text-muted-foreground">Messages for the team in the last 30 days.{!data.maySend && ' A head or the super admin writes here.'}</p>
        {!data.notices.length && <p className="mt-3 text-sm">No messages yet.</p>}
        {data.notices.length > 0 && <ul className="mt-3 divide-y divide-border">{data.notices.map((one) => <li key={one.id} className="py-3"><p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground"><span className="font-semibold text-foreground">{one.by}</span>{when(one.at)}{!one.all && <StatusTag status="info">Not to everybody</StatusTag>}</p><p className="mt-1 whitespace-pre-line break-words">{one.text}</p>{data.mayAll && <p className="mt-2 flex flex-wrap gap-2">{([['Phone', one.phone, 'approved'], ['Email', one.email, 'info'], ['Not sent', one.failed, 'rejected']] as const).map(([label, names, colour]) => !!names?.length && <StatusTag key={label} status={colour}>{label}: {names.length}</StatusTag>)}{one.group && <StatusTag status="approved">Element group</StatusTag>}</p>}{data.mayAll && <p className="mt-2 text-sm text-muted-foreground">{one.seen?.length ? `Seen by ${one.seen.map((mark) => `${mark.name} (${when(mark.at)})`).join(', ')}` : 'Nobody has seen it in the portal yet.'}</p>}</li>)}</ul>}
      </section>}
    </>
  )
}
