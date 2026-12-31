'use client'

import { useCallback, useEffect, useState } from 'react'
import { Phone, Trash2 } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import { AdminEmpty, AdminHeading, useCanEdit } from '@/components/AdminShell'
import { adminFetch, errorText, whatsAppLink } from '@/lib/admin-client'

type Message = { id: string; name: string; phone: string; email?: string | null; message: string; product_interest?: string; status?: string; created_at: string }

// The saved value stays the same as before, only the label on screen is shorter.
const STATUSES = [['Inquiry received', 'New'], ['Contacted', 'Contacted'], ['Call back', 'Call back'], ['Ordered', 'Ordered'], ['Closed', 'Closed']] as const

function normalize(status?: string) {
  const value = (status || '').toLowerCase()
  if (!value || value === 'pending') return 'Inquiry received'
  if (['converted', 'complete', 'completed'].includes(value)) return 'Ordered'
  if (value.includes('call')) return 'Call back'
  return STATUSES.find(([saved]) => saved.toLowerCase() === value)?.[0] || 'Inquiry received'
}

export default function AdminInquiries() {
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [filter, setFilter] = useState('')
  const [search, setSearch] = useState('')
  const canEdit = useCanEdit()
  const [error, setError] = useState('')

  const load = useCallback(() => adminFetch<{ inquiries: Message[] }>('/api/admin/inquiries').then((data) => { setMessages(data.inquiries || []); setError('') }).catch((problem) => { setError(errorText(problem)); setMessages((value) => value || []) }), [])
  useEffect(() => { load() }, [load])

  const setStatus = async (id: string, status: string) => {
    setMessages((list) => list?.map((item) => (item.id === id ? { ...item, status } : item)) || null)
    try { await adminFetch('/api/admin/inquiries', { method: 'PATCH', body: { id, status } }) } catch (problem) { await load(); setError(errorText(problem)) }
  }
  const remove = async (item: Message) => {
    if (!window.confirm(`Delete the message from ${item.name}? This cannot be undone.`)) return
    try { await adminFetch('/api/admin/inquiries', { method: 'DELETE', body: { id: item.id } }); await load() } catch (problem) { setError(errorText(problem)) }
  }

  const all = messages || []
  const term = search.trim().toLowerCase()
  const shown = all.filter((item) => (!filter || normalize(item.status) === filter) && `${item.name} ${item.phone} ${item.email || ''} ${item.message} ${item.product_interest || ''}`.toLowerCase().includes(term))

  return (
    <>
      <AdminHeading title="Website messages" text="Questions sent with the form on the website." />
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      <div className="mb-5 space-y-3">
        <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={!filter} onClick={() => setFilter('')} className="chip">All {all.length}</button>{STATUSES.map(([saved, label]) => <button key={saved} type="button" aria-pressed={filter === saved} onClick={() => setFilter(saved)} className="chip">{label} {all.filter((item) => normalize(item.status) === saved).length}</button>)}</div>
        <input type="search" aria-label="Search messages" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, phone or words" className="field mt-0 max-w-md" />
      </div>
      {!messages ? <p className="text-muted-foreground">Loading…</p> : !shown.length ? <AdminEmpty>{all.length ? 'No messages match.' : 'No messages yet.'}</AdminEmpty> : (
        <ul className="space-y-3">
          {shown.map((item) => (
            <li key={item.id} className="panel">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="font-semibold">{item.name}</p><p className="text-sm text-muted-foreground">{item.product_interest || 'General question'} · {new Date(item.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</p></div>
                <select disabled={!canEdit} aria-label={`Status of the message from ${item.name}`} value={normalize(item.status)} onChange={(event) => setStatus(item.id, event.target.value)} className="field mt-0 w-auto py-2">{STATUSES.map(([saved, label]) => <option key={saved} value={saved}>{label}</option>)}</select>
              </div>
              <p className="mt-3 whitespace-pre-line break-words leading-relaxed">{item.message}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a href={whatsAppLink(item.phone)} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-small"><WhatsAppIcon className="size-4" />WhatsApp {item.phone}</a>
                <a href={`tel:${item.phone}`} className="btn btn-outline btn-small"><Phone className="size-4" aria-hidden="true" />Call</a>
                {item.email && <a href={`mailto:${item.email}`} className="btn btn-outline btn-small">{item.email}</a>}
                <button data-edit type="button" onClick={() => remove(item)} className="btn btn-danger btn-small ml-auto"><Trash2 className="size-4" aria-hidden="true" />Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
