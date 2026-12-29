'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Search, UserPlus } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'
import { LEVELS, type Level } from '@/lib/staff-types'

type Member = { id: string; email: string; name: string; owner: boolean; superAdmin: boolean; lastLogin: string | null }
type Login = Member & { confirmed: boolean; admin: boolean; level: Level | null }

const ROLES: Record<string, string> = { customer: 'Customer', admin: 'Admin', head: 'Staff: Head', senior: 'Staff: Senior', associate: 'Staff: Associate' }
const roleOf = (person: Login) => person.superAdmin ? 'super' : person.admin ? 'admin' : person.level || 'customer'

export default function AdminTeam() {
  const [team, setTeam] = useState<Member[] | null>(null)
  const [people, setPeople] = useState<Login[] | null>(null)
  const [search, setSearch] = useState('')
  const [show, setShow] = useState('')
  const [canChange, setCanChange] = useState(false)
  const [email, setEmail] = useState('')
  const [added, setAdded] = useState('') // the person who still has to hear about it
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [askId, setAskId] = useState('')

  const load = useCallback(() => adminFetch<{ team: Member[]; canChange: boolean; people?: Login[] }>('/api/admin/team').then((data) => { setTeam(data.team || []); setPeople(data.people || null); setCanChange(data.canChange) }), [])
  useEffect(() => { load().catch((problem) => { setError(errorText(problem)); setTeam([]) }) }, [load])

  async function change(method: 'POST' | 'PATCH' | 'DELETE', body: unknown, done: string) {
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
      <AdminHeading title={canChange ? 'Users and roles' : 'Admins'} text={canChange ? 'Everybody who has signed in on the website. Choose what each person may do.' : 'People who can open this admin portal. They manage the website and the schedule.'} />
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {message && <div role="status" className="note-ok mb-4"><p>{message}</p>{added && <a href={`https://wa.me/?text=${encodeURIComponent(invitation())}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-small mt-3"><WhatsAppIcon className="size-4" />Tell them on WhatsApp</a>}</div>}

      {canChange && <form onSubmit={add} className="panel mb-6">
        <h2 className="text-lg font-semibold">Add an admin who has not signed in yet</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="label min-w-0 flex-1 basis-64">Their Google email<input required type="email" autoComplete="off" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@gmail.com" className="field" /></label>
          <button type="submit" disabled={busy} className="btn btn-primary"><UserPlus className="size-4" aria-hidden="true" />{busy ? 'Saving…' : 'Add admin'}</button>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Check the email carefully: whoever owns it can open this portal. They sign in with Google and need no password from you.</p>
      </form>}

      {canChange && people && <Everybody people={people} search={search} setSearch={setSearch} show={show} setShow={setShow} busy={busy} change={(person, role, staffToo) => change('PATCH', { id: person.id, admin: role === 'admin', level: role === 'admin' ? staffToo : role === 'customer' ? null : role }, `${person.name || person.email} is now: ${ROLES[role]}.`)} />}
      {canChange && people && <p className="mt-4 text-sm text-muted-foreground">Admins manage the website and can change the schedule. Heads approve leave and make the schedule. Seniors see all wishes and can enter those of associates. Associates see their own page. All staff can look at the website section, but not change it. Only part-time employees also add product photos and change product details there. Names, first working day and day off are under Staff.</p>}

      {!team && <p className="text-muted-foreground">Loading…</p>}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {(people ? [] : team || []).map((member) => (
          <li key={member.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words font-medium">{member.name || member.email}{(member.superAdmin || member.owner) && <span className="ml-2 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">{member.superAdmin ? 'Super admin' : 'Admin, set in Vercel'}</span>}</p>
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
      {team && !canChange && !error && <p className="mt-4 text-sm text-muted-foreground">Only the super admin can add or remove admins and staff, and switch roles.</p>}
    </>
  )
}

function Everybody({ people, search, setSearch, show, setShow, busy, change }: { people: Login[]; search: string; setSearch: (text: string) => void; show: string; setShow: (role: string) => void; busy: boolean; change: (person: Login, role: string, staffToo: Level | null) => Promise<boolean> }) {
  const [ask, setAsk] = useState<{ id: string; role: string } | null>(null)
  const words = search.trim().toLowerCase()
  const found = people.filter((person) => (!show || roleOf(person) === show) && (!words || `${person.name} ${person.email}`.toLowerCase().includes(words)))
  return (
    <section aria-label="All users">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="label relative min-w-0 flex-1 basis-60">Find a person<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email" className="field !pl-10" /><Search className="absolute bottom-3 left-3.5 size-4 text-muted-foreground" aria-hidden="true" /></label>
        <label className="label">Role<select value={show} onChange={(event) => setShow(event.target.value)} className="field"><option value="">All ({people.length})</option>{Object.entries(ROLES).map(([role, label]) => <option key={role} value={role}>{label} ({people.filter((person) => roleOf(person) === role).length})</option>)}</select></label>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card empty:hidden">
        {found.slice(0, 100).map((person) => { const role = roleOf(person), asking = ask?.id === person.id ? ask : null; return <li key={person.id} className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0"><p className="break-words font-medium">{person.name || person.email}</p><p className="break-words text-sm text-muted-foreground">{person.name && `${person.email} · `}{person.lastLogin ? `Last login ${new Date(person.lastLogin).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : 'Has not logged in yet'}{person.admin && person.level && ` · also staff: ${LEVELS[person.level]}`}</p></div>
            {role === 'super' ? <span className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-foreground">Super admin</span> : person.owner ? <span className="rounded-full bg-secondary px-3 py-1.5 text-xs font-medium">Admin, set in Vercel</span>
              : <select aria-label={`Role of ${person.name || person.email}`} disabled={busy || !person.confirmed} value={asking?.role || role} onChange={(event) => setAsk(event.target.value === role ? null : { id: person.id, role: event.target.value })} className="field !mt-0 !w-auto">{Object.entries(ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>}
          </div>
          {asking && <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950"><p className="w-full font-medium">Make {person.name || person.email} {ROLES[asking.role]}?{asking.role === 'admin' && ' They manage the website and the schedule, and no longer check in.'}{asking.role === 'customer' && ' They can no longer open the admin or staff pages.'}{person.level && ['admin', 'customer'].includes(asking.role) && ' Their schedule, check-ins, leave and wishes are deleted forever.'}</p><button type="button" disabled={busy} onClick={async () => { await change(person, asking.role, person.level); setAsk(null) }} className="btn btn-primary btn-small">Yes, change it</button><button type="button" disabled={busy} onClick={() => setAsk(null)} className="btn btn-outline btn-small">Cancel</button></div>}
        </li> })}
      </ul>
      {!found.length && <p className="text-muted-foreground">Nobody found.</p>}
      {found.length > 100 && <p className="mt-3 text-sm text-muted-foreground">The first 100 of {found.length} are shown. Search for a name or email to see others.</p>}
    </section>
  )
}
