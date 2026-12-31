'use client'

import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'

type Status = { configured: boolean; checks: Record<string, boolean>; templates: Record<string, string>; staff: { phone: string; name: string }[]; webhookUrl: string }
type ActionResult = { ok: boolean; message: string; results?: { to: string; ok: boolean; error?: string }[] }

const STEPS = [
  { action: 'check', title: 'Check the connection', text: 'Tests the token and the WhatsApp number.', button: 'Check' },
  { action: 'subscribe', title: 'Connect the app', text: 'Needed one time, so staff can tap “Accept”.', button: 'Connect' },
  { action: 'test', title: 'Send a test alert', text: 'Goes to everybody who switched on alerts in HRIS, under Notifications.', button: 'Send test' },
] as const

export default function AdminWhatsApp() {
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState('')
  const [log, setLog] = useState<ActionResult[]>([])
  const [error, setError] = useState('')

  useEffect(() => { adminFetch<Status>('/api/admin/whatsapp').then(setStatus).catch((problem) => setError(errorText(problem))) }, [])

  async function run(action: (typeof STEPS)[number]['action']) {
    setBusy(action)
    try {
      const response = await fetch('/api/admin/whatsapp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      const data = (await response.json().catch(() => null)) as ActionResult | null
      setLog((items) => [data && typeof data.message === 'string' ? data : { ok: false, message: 'The request failed. Please try again.' }, ...items].slice(0, 10))
    } catch { setLog((items) => [{ ok: false, message: 'No internet connection. Please try again.' }, ...items]) } finally { setBusy('') }
  }

  return (
    <>
      <AdminHeading title="WhatsApp alerts" text="The connection that sends new orders to the team’s WhatsApp. Who gets them is set in HRIS, under Notifications." />
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {status && <p className={`${status.configured ? 'note-ok' : 'rounded-xl bg-amber-50 p-3.5 text-sm text-amber-950'} mb-5`}>{status.configured ? 'Staff alerts are set up.' : 'Staff alerts are off. The team gets an email for each new order.'}</p>}
      <ol className="space-y-3">{STEPS.map((step, index) => <li key={step.action} className="panel flex flex-wrap items-center gap-4 !p-4"><span className="flex size-9 items-center justify-center rounded-full bg-secondary font-semibold text-secondary-foreground" aria-hidden="true">{index + 1}</span><div className="min-w-0 flex-1 basis-48"><p className="font-semibold">{step.title}</p><p className="text-sm text-muted-foreground">{step.text}</p></div><button type="button" disabled={!!busy || !status?.configured} onClick={() => run(step.action)} className="btn btn-outline btn-small">{busy === step.action ? 'Please wait…' : step.button}</button></li>)}</ol>
      {log.length > 0 && <ul className="mt-5 space-y-2" aria-live="polite">{log.map((entry, index) => <li key={index} className={entry.ok ? 'note-ok' : 'note-error'}><p className="font-medium">{entry.message}</p>{entry.results?.map((result) => <p key={result.to}>+{result.to}: {result.ok ? 'sent' : result.error}</p>)}</li>)}</ul>}
      {status && <details className="panel mt-6"><summary className="font-semibold">Settings in Vercel</summary><ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">{Object.entries(status.checks).map(([name, ok]) => <li key={name} className="flex items-center gap-2">{ok ? <Check className="size-4 text-primary" aria-label="Set" /> : <X className="size-4 text-red-700" aria-label="Missing" />}{name}</li>)}</ul><dl className="mt-5 space-y-2 text-sm"><div><dt className="text-muted-foreground">Message templates</dt><dd>{status.templates.alert}, {status.templates.taken} ({status.templates.language})</dd></div><div><dt className="text-muted-foreground">Staff</dt><dd>{status.staff.map((person) => `${person.name} (+${person.phone})`).join(', ') || 'None'}</dd></div><div><dt className="text-muted-foreground">Webhook address for Meta</dt><dd className="break-all">{status.webhookUrl}</dd></div></dl></details>}
    </>
  )
}
