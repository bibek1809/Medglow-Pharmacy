'use client'

import Link from '@/components/AppLink'
import { useEffect, useState, type FormEvent } from 'react'
import { GoogleButton } from '@/components/AccountMenu'
import { LogoMark } from '@/components/BrandIcons'

export default function AdminLogin({ googleOn = false, staff = false }: { googleOn?: boolean; staff?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Back from Google without reaching the admin area: say why.
  useEffect(() => {
    const reason = new URL(window.location.href).searchParams.get('login')
    if (!reason) return
    setError(reason === 'not-admin' ? staff ? 'यो Google खाता कर्मचारी सूचीमा छैन। अर्को खाता छान्नुहोस्, वा एडमिनलाई तपाईंको इमेल थप्न भन्नुहोस्।' : 'This Google account is not on the admin list. Choose another account, or ask the owner to add your email.' : reason === 'unavailable' ? 'Google sign-in is not ready yet. Please use your password.' : 'Google sign-in did not finish. Please try again.')
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [staff])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      const response = await fetch('/api/admin/login', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) })
      const data = await response.json().catch(() => ({}))
      if (response.status === 429) throw new Error('Too many tries. Please wait 15 minutes.')
      if (!response.ok) throw new Error(data.error || 'Could not log in.')
      window.location.reload()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not log in.'); setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-secondary px-4 py-10">
      <div className="w-full max-w-sm">
        <form onSubmit={submit} className="rounded-3xl bg-card p-7 shadow-xl shadow-primary/10 sm:p-8">
          <LogoMark className="size-12" />
          <h1 className="mt-5 text-2xl font-bold tracking-tight">{staff ? 'MedGlow staff' : 'MedGlow admin'}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{staff ? 'चेक इन, छुट्टी र तालिकाका लागि साइन इन गर्नुहोस्।' : 'Log in to manage orders and products.'}</p>
          {googleOn && <><GoogleButton className="mt-6 w-full" /><p className="mt-2 text-center text-xs text-muted-foreground">{staff ? 'कर्मचारी सूचीमा भएका इमेलका लागि मात्र।' : 'For emails on the admin list only.'}</p>{!staff && <p className="mt-4 text-center text-sm text-muted-foreground">or use your password</p>}</>}
          {staff && !googleOn && <p className="note-error mt-6">अहिले Google साइन इन चलेको छैन। कृपया केही बेरमा फेरि प्रयास गर्नुहोस्।</p>}
          {staff ? error && <p role="alert" className="note-error mt-4">{error}</p> : <div className="mt-4 space-y-4">
            <label className="label">Email<input required type="email" autoComplete="username" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} className="field" /></label>
            <label className="label">Password<input required type={show ? 'text' : 'password'} autoComplete="current-password" maxLength={200} value={password} onChange={(event) => setPassword(event.target.value)} className="field" /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} className="size-4 accent-primary" />Show password</label>
            {error && <p role="alert" className="note-error">{error}</p>}
            <button type="submit" disabled={busy} className="btn btn-primary w-full">{busy ? 'Logging in…' : 'Log in'}</button>
          </div>}
        </form>
        <p className="mt-5 text-center text-sm"><Link href="/" className="text-link">Back to the website</Link></p>
      </div>
    </main>
  )
}
