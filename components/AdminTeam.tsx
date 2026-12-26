'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { UserPlus } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'

type Member = { id: string; email: string; name: string; owner: boolean; lastLogin: string | null }

export default function AdminTeam() {
  const [team, setTeam] = useState<Member[] | null>(null)
  const [canChange, setCanChange] = useState(false)
  const [email, setEmail] = useState('')
  const [added, setAdded] = useState('') // the person who still has to hear about it
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [askId, setAskId] = useState('')

  const load = useCallback(() => adminFetch<{ team: Member[]; canChange: boolean }>('/api/admin/team').then((data) => { setTeam(data.team || []); setCanChange(data.canChange) }), [])
  useEffect(() => { load().catch((problem) => { setError(errorText(problem)); setTeam([]) }) }, [load])

  async function change(method: 'POST' | 'DELETE', body: unknown, done: string) {
    setBusy(true); setError(''); setMessage(''); setAdded('')
    try {
      await adminFetch('/api/admin/team', { method, body })
      await load()
      setMessage(done)
      return true
    } catch (problem) { setError(errorText(problem)); return false } finally { setBusy(false); setAskId('') }
  }

  async function add(event: FormEvent) {
    event.preventDefault()
    const person = email.trim().toLowerCase()
    if (await change('POST', { email: person }, `${person} is an admin now.`)) { setAdded(person); setEmail('') }
  }

  const invitation = () => `You can now open the MedGlow admin portal.\n1. Open ${window.location.origin}/admin\n2. Press the Google button\n3. Choose ${added}`

  return (
    <>
      <AdminHeading title="Team" text="People who can open this admin portal. They can see orders and customers, and change products." />
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {message && <div role="status" className="note-ok mb-4"><p>{message}</p>{added && <a href={`https://wa.me/?text=${encodeURIComponent(invitation())}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-small mt-3"><WhatsAppIcon className="size-4" />Tell them on WhatsApp</a>}</div>}

      {canChange && <form onSubmit={add} className="panel mb-6">
        <h2 className="text-lg font-semibold">Add an admin</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="label min-w-0 flex-1 basis-64">Their Google email<input required type="email" autoComplete="off" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@gmail.com" className="field" /></label>
          <button type="submit" disabled={busy} className="btn btn-primary"><UserPlus className="size-4" aria-hidden="true" />{busy ? 'Saving…' : 'Add admin'}</button>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Check the email carefully: whoever owns it can open this portal. They sign in with Google and need no password from you.</p>
      </form>}

      {!team && <p className="text-muted-foreground">Loading…</p>}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {(team || []).map((member) => (
          <li key={member.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words font-medium">{member.name || member.email}{member.owner && <span className="ml-2 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">Owner</span>}</p>
                <p className="break-words text-sm text-muted-foreground">{member.name && `${member.email} · `}{member.lastLogin ? `Last login ${new Date(member.lastLogin).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Has not logged in yet'}</p>
              </div>
              {canChange && !member.owner && askId !== member.id && <button type="button" disabled={busy} onClick={() => setAskId(member.id)} className="btn btn-outline btn-small text-red-800">Remove</button>}
            </div>
            {askId === member.id && <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-950">
              <p className="font-medium">Remove {member.name || member.email}? They cannot open the admin portal any more, but they can still shop as a customer.</p>
              <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => change('DELETE', { id: member.id }, `${member.name || member.email} is not an admin any more.`)} className="btn btn-small bg-red-700 text-white hover:bg-red-800">Yes, remove</button><button type="button" disabled={busy} onClick={() => setAskId('')} className="btn btn-outline btn-small">Keep</button></div>
            </div>}
          </li>
        ))}
      </ul>
      {team && !canChange && !error && <p className="mt-4 text-sm text-muted-foreground">Only the owner can add or remove admins.</p>}
    </>
  )
}
