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
      if (now === 'on') close(); else if (now === 'blocked') setState('blocked'); else setError('ब्राउजरले सोध्दा कृपया “Allow” थिच्नुहोस्।')
    } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }
  if (!state) return null
  return (
    <dialog ref={dialog} lang="ne" aria-labelledby="ask-title" onClose={close} className="m-auto w-[min(92vw,26rem)] rounded-3xl bg-card p-6 text-foreground backdrop:bg-black/60">
      <BellRing className="size-8 text-primary" aria-hidden="true" />
      <h2 id="ask-title" className="mt-3 text-xl font-bold">सूचना खोल्नुहोस्</h2>
      {state === 'off' && <p className="mt-2 text-muted-foreground">टिमका सबैलाई यो चाहिन्छ। नयाँ अर्डर, सन्देश, तालिका र छुट्टीको सूचना यो पृष्ठ बन्द हुँदा पनि यहीँ आउँछ। बटन थिच्नुहोस्, अनि “Allow” थिच्नुहोस्।</p>}
      {state === 'iphone' && <p className="mt-2 text-muted-foreground">iPhone मा यो पृष्ठ Safari मा खोल्नुहोस्। Share थिचेर “Add to Home Screen” छान्नुहोस्। होम स्क्रिनबाट MedGlow team खोलेर साइन इन गर्नुहोस्। त्यहाँ फेरि सोध्छ।</p>}
      {state === 'blocked' && <p className="mt-2 text-muted-foreground">ब्राउजरले यो वेबसाइटको सूचना रोकेको छ। ब्राउजरको सेटिङमा सूचना (Notifications) खोल्नुहोस् र पृष्ठ फेरि खोल्नुहोस्।</p>}
      {error && <p role="alert" className="note-error mt-3">{error}</p>}
      <div className="mt-5 flex flex-wrap gap-2">
        {state === 'off' && <button type="button" disabled={busy} onClick={allow} className="btn btn-primary">{busy ? 'पर्खनुहोस्…' : 'सूचना खोल्नुहोस्'}</button>}
        <button type="button" disabled={busy} onClick={() => dialog.current?.close()} className="btn btn-outline">{state === 'off' ? 'अहिले होइन' : 'ठिक छ'}</button>
      </div>
    </dialog>
  )
}
