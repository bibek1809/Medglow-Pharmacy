'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { COMPLAINT, COMPLAINT_DAYS } from '@/lib/form-input'

const TOPICS = ['Product question', 'Skin care advice', 'Blood test', 'Baby care', COMPLAINT, 'Something else']
const EMPTY = { name: '', phone: '', message: '', product_interest: TOPICS[0] }

export default function InquiryForm() {
  const [form, setForm] = useState(EMPTY)
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState('')
  const [complained, setComplained] = useState(false)
  const complaint = form.product_interest === COMPLAINT

  // The link "Complaints" at the bottom of every page opens the form with the right topic.
  useEffect(() => {
    const look = () => { if (window.location.hash === '#complaint') { setForm((value) => ({ ...value, product_interest: COMPLAINT })); setState('idle') } }
    look()
    window.addEventListener('hashchange', look)
    return () => window.removeEventListener('hashchange', look)
  }, [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setState('sending'); setError('')
    try {
      const response = await fetch('/api/inquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not send your message. Please use WhatsApp.')
      setComplained(complaint); setForm(EMPTY); setState('sent')
    } catch (problem) {
      setError(problem instanceof TypeError ? 'No internet connection. Check your internet and try again.' : problem instanceof Error ? problem.message : 'Could not send your message. Please use WhatsApp.'); setState('idle')
    }
  }

  return (
    <div id="complaint" className="panel scroll-mt-28 sm:p-8">
      <h2 className="text-xl font-semibold">Ask us anything</h2>
      <p className="mt-1.5 text-muted-foreground">Leave your number and we will call or message you back.</p>
      {state === 'sent' ? (
        <div className="mt-6" role="status"><p className="note-ok">{complained ? `We have your complaint and answer it within ${COMPLAINT_DAYS} days.` : 'Thank you. Your message reached us and we will contact you soon.'}</p><button type="button" onClick={() => setState('idle')} className="btn btn-outline mt-4">Send another message</button></div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="label">Your name<input required minLength={3} maxLength={60} autoComplete="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="field" /></label>
            <label className="label">Mobile number<input required type="tel" inputMode="tel" maxLength={25} autoComplete="tel" placeholder="98XXXXXXXX" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="field" /></label>
          </div>
          <label className="label">Topic<select value={form.product_interest} onChange={(event) => setForm({ ...form, product_interest: event.target.value })} className="field">{TOPICS.map((topic) => <option key={topic}>{topic}</option>)}</select></label>
          {complaint && <p className="rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground">Please write your order number and what went wrong. We answer every complaint within {COMPLAINT_DAYS} days.</p>}
          <label className="label">Message<textarea required rows={4} maxLength={2000} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} className="field" /></label>
          {error && <p role="alert" className="note-error">{error}</p>}
          <button type="submit" disabled={state === 'sending'} className="btn btn-primary w-full">{state === 'sending' ? 'Sending…' : 'Send message'}</button>
          <p className="text-center text-xs text-muted-foreground">We only use your details to answer you. Please do not send medical reports here.</p>
        </form>
      )}
    </div>
  )
}
