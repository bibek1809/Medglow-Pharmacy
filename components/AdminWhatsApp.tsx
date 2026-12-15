'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

type Status = { configured: boolean; checks: Record<string, boolean>; templates: Record<string, string>; staff: { phone: string; name: string }[]; webhookUrl: string }
type ActionResult = { ok: boolean; message: string; results?: { to: string; ok: boolean; error?: string }[] }

export default function AdminWhatsApp() {
  const [status, setStatus] = useState<Status | null>(null)
  const [busy, setBusy] = useState('')
  const [log, setLog] = useState<ActionResult[]>([])

  useEffect(() => {
    fetch('/api/admin/whatsapp', { cache: 'no-store' }).then((response) => response.json()).then(setStatus).catch(() => undefined)
  }, [])

  async function run(action: 'check' | 'subscribe' | 'test') {
    setBusy(action)
    try {
      const response = await fetch('/api/admin/whatsapp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
      const data = (await response.json().catch(() => ({ ok: false, message: 'Request failed' }))) as ActionResult
      setLog((items) => [data, ...items])
    } finally {
      setBusy('')
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-semibold">WhatsApp order alerts</h1><Link href="/admin/orders" className="text-sm underline">Orders →</Link></div>
      {status && (
        <section className="mt-6 rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">Vercel settings</h2>
          <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">{Object.entries(status.checks).map(([name, ok]) => <li key={name}>{ok ? '✅' : '❌'} {name}</li>)}</ul>
          <p className="mt-3 text-sm text-muted-foreground">Templates: {status.templates.alert} / {status.templates.taken} ({status.templates.language})</p>
          <p className="mt-1 text-sm text-muted-foreground">Staff: {status.staff.map((person) => `${person.name} (+${person.phone})`).join(', ') || 'none'}</p>
          <p className="mt-1 text-sm text-muted-foreground">Webhook URL for Meta: <code className="rounded bg-muted px-1">{status.webhookUrl}</code></p>
        </section>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" disabled={!!busy} onClick={() => run('check')} className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{busy === 'check' ? 'Checking…' : '1. Check connection'}</button>
        <button type="button" disabled={!!busy} onClick={() => run('subscribe')} className="rounded-lg border border-border px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{busy === 'subscribe' ? 'Subscribing…' : '2. Subscribe app to WhatsApp account'}</button>
        <button type="button" disabled={!!busy} onClick={() => run('test')} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy === 'test' ? 'Sending…' : '3. Send test alert'}</button>
      </div>
      <ul className="mt-6 space-y-3">
        {log.map((entry, index) => (
          <li key={index} className={`rounded-xl p-4 text-sm ${entry.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900'}`}>
            <p className="font-medium">{entry.message}</p>
            {entry.results?.map((result) => <p key={result.to}>+{result.to}: {result.ok ? 'sent' : result.error}</p>)}
          </li>
        ))}
      </ul>
    </main>
  )
}
