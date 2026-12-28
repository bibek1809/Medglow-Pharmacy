'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import PhotoField from '@/components/PhotoField'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import { adminFetch, errorText } from '@/lib/admin-client'

type Notice = { id: string; news_title: string; headline?: string | null; picture_link?: string | null; is_active: boolean; created_at: string }
const EMPTY = { id: '', news_title: '', headline: '', picture_link: '', is_active: true }

export default function AdminNews() {
  const [notices, setNotices] = useState<Notice[] | null>(null)
  const [draft, setDraft] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  const load = useCallback(() => adminFetch<{ news: Notice[] }>('/api/admin/news').then((data) => setNotices(data.news || [])).catch((problem) => { setError(errorText(problem)); setNotices((value) => value || []) }), [])
  useEffect(() => { load() }, [load])

  const run = async (work: () => Promise<unknown>, message: string) => {
    setBusy(true); setError(''); setDone('')
    try { await work(); await load(); setDone(message); return true } catch (problem) { setError(errorText(problem)); return false } finally { setBusy(false) }
  }
  const save = async (event: FormEvent) => {
    event.preventDefault()
    const { id, ...values } = draft
    if (await run(() => adminFetch('/api/admin/news', { method: id ? 'PATCH' : 'POST', body: id ? draft : values }), id ? 'Notice saved.' : 'Notice posted on the website.')) setDraft(EMPTY)
  }
  const edit = (item: Notice) => { setDraft({ id: item.id, news_title: item.news_title, headline: item.headline || '', picture_link: item.picture_link || '', is_active: item.is_active }); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const remove = (item: Notice) => { if (window.confirm(`Delete the notice "${item.news_title}"?`)) run(() => adminFetch('/api/admin/news', { method: 'DELETE', body: { id: item.id } }), 'Notice deleted.') }

  return (
    <>
      <AdminHeading title="Notices" text="Offers and news for the yellow line at the top of the website and the pop-up. Visitors see the pop-up once a day, and again when you post something new." />
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {done && <p role="status" className="note-ok mb-4">{done}</p>}
      <form data-edit onSubmit={save} className="panel space-y-4">
        <h2 className="text-lg font-semibold">{draft.id ? 'Change notice' : 'Post a notice'}</h2>
        <label className="label">Title<input required maxLength={500} value={draft.news_title} onChange={(event) => setDraft({ ...draft, news_title: event.target.value })} placeholder="Free delivery in Bhaktapur this week" className="field" /></label>
        <label className="label">Short text for the yellow line (optional, the title is used if empty)<input maxLength={1000} value={draft.headline} onChange={(event) => setDraft({ ...draft, headline: event.target.value })} className="field" /></label>
        <PhotoField label="Picture (optional)" value={draft.picture_link} onChange={(picture_link) => setDraft((value) => ({ ...value, picture_link }))} onError={setError} />
        <label className="flex items-center gap-2.5 text-sm font-medium"><input type="checkbox" checked={draft.is_active} onChange={(event) => setDraft({ ...draft, is_active: event.target.checked })} className="size-4 accent-primary" />Show on the website</label>
        <div className="flex gap-2"><button type="submit" disabled={busy} className="btn btn-primary">{draft.id ? 'Save notice' : 'Post notice'}</button>{draft.id && <button type="button" onClick={() => setDraft(EMPTY)} className="btn btn-outline">Cancel</button>}</div>
      </form>
      <h2 className="mb-3 mt-9 text-lg font-semibold">All notices</h2>
      {!notices ? <p className="text-muted-foreground">Loading…</p> : !notices.length ? <AdminEmpty>No notices yet.</AdminEmpty> : <ul className="space-y-3">{notices.map((item) => <li key={item.id} className="panel flex flex-wrap items-center gap-4 !p-4">{item.picture_link && <img src={item.picture_link} alt="" className="size-14 rounded-lg border border-border object-cover" />}<div className="min-w-0 flex-1"><p className="font-semibold">{item.news_title}</p><p className="text-sm text-muted-foreground">{item.is_active ? 'On the website' : 'Hidden'} · {new Date(item.created_at).toLocaleDateString('en-GB')}</p></div><div data-edit className="flex gap-2"><button type="button" onClick={() => edit(item)} className="btn btn-outline btn-small">Edit</button><button type="button" disabled={busy} onClick={() => remove(item)} className="btn btn-danger btn-small">Delete</button></div></li>)}</ul>}
    </>
  )
}
