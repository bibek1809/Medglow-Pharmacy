'use client'

import { useEffect, useRef, useState } from 'react'
import { BellRing } from 'lucide-react'
import { adminFetch, errorText } from '@/lib/admin-client'
import { ASKED, phoneState, switchPhoneOn, type PhoneState } from '@/lib/phone-alerts'

const today = () => new Date().toDateString()

/**
 * Asks after the login whether this phone or computer may show notifications. The question of the browser itself only
 * comes after a tap, so this one comes first. After "Not now" it asks again the next day,
 * because the schedule and messages for the team are for everybody.
 */
export default function PhoneAsk() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [state, setState] = useState<PhoneState | ''>('')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')

  useEffect(() => {
    // An iPhone opens the page that the home screen icon was made for.
    document.querySelector('link[rel="manifest"]')?.setAttribute('href', '/staff-app.json')
    let here = true
    ;(async () => {
      try {
        if (localStorage.getItem(ASKED) === today()) return
        const now = await phoneState()
        if (now !== 'off' && now !== 'iphone') return
        // The shop login is never asked, and nobody whose pop-ups a head switched off.
        const { ask } = await adminFetch<{ ask: boolean }>('/api/staff/phone')
        if (here && ask) setState(now)
      } catch { /* the button on My page is still there */ }
    })()
    return () => { here = false }
  }, [])
  useEffect(() => { if (state && !dialog.current?.open) dialog.current?.showModal() }, [state])

  function close() { try { localStorage.setItem(ASKED, today()) } catch { /* asked again next time */ } setState('') }
  async function allow() {
    setBusy(true); setError('')
    try {
      const now = await switchPhoneOn()
      if (now === 'on') close(); else if (now === 'blocked') setState('blocked'); else setError('Please press “Allow” when your browser asks.')
    } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }
  if (!state) return null
  return (
    <dialog ref={dialog} aria-labelledby="ask-title" onClose={close} className="m-auto w-[min(92vw,26rem)] rounded-3xl bg-card p-6 text-foreground backdrop:bg-black/60">
      <BellRing className="size-8 text-primary" aria-hidden="true" />
      <h2 id="ask-title" className="mt-3 text-xl font-bold">Turn on notifications</h2>
      {state === 'off' && <p className="mt-2 text-muted-foreground">Everybody in the team needs them. New orders, messages, your schedule and your leave pop up on this screen, also when this page is closed. Press the button, then press “Allow”.</p>}
      {state === 'iphone' && <p className="mt-2 text-muted-foreground">On an iPhone, open this page in Safari. Press Share, then “Add to Home Screen”. Open MedGlow team from the home screen and sign in there. It asks you again.</p>}
      {state === 'blocked' && <p className="mt-2 text-muted-foreground">Your browser blocks pop-ups from this website. Open the browser settings for this page, allow notifications and load the page again.</p>}
      {error && <p role="alert" className="note-error mt-3">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        {state === 'off' && <button type="button" disabled={busy} onClick={allow} className="btn btn-primary">{busy ? 'Please wait…' : 'Turn on notifications'}</button>}
        <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="btn btn-outline">{state === 'off' ? 'Not now' : 'OK'}</button>
      </div>
    </dialog>
  )
}
