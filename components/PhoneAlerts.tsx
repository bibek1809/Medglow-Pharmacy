'use client'

import { useEffect, useState } from 'react'
import { Smartphone } from 'lucide-react'
import { errorText } from '@/lib/admin-client'
import { onPhoneChange, phoneState, switchPhoneOff, switchPhoneOn, type PhoneState } from '@/lib/phone-alerts'

/** Turns notifications on for the phone in the person's hand. `quiet`: only shown while there is something to do. */
export default function PhoneAlerts({ quiet = false, onChange }: { quiet?: boolean; onChange?: () => void }) {
  const [state, setState] = useState<PhoneState | ''>('')
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  useEffect(() => {
    const look = () => { phoneState().then(setState, () => setState('never')) }
    look()
    return onPhoneChange(look)
  }, [])

  async function change(work: () => Promise<PhoneState>) {
    setBusy(true); setError('')
    try { setState(await work()); onChange?.() } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }
  // Chrome on a computer shows them too, in the corner of the screen.
  const place = state && (/Android|iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1) ? 'फोन' : 'कम्प्युटर'
  if (!state || (quiet && (state === 'on' || state === 'never'))) return null
  return (
    <section lang="ne" className={`panel flex flex-wrap items-center justify-between gap-3 ${quiet ? 'mt-4' : 'mb-4'}`}>
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="flex items-center gap-2 font-semibold"><Smartphone className="size-4" aria-hidden="true" />{state === 'on' ? `यो ${place}मा सूचना खुला छ` : `यो ${place}मा सूचना`}</h2>
        {state === 'on' && <p className="text-sm text-muted-foreground">टिमका सबै सूचना यहीँ आउँछन्। अरू केही गर्नु पर्दैन।</p>}
        {state === 'off' && <p className="text-sm text-muted-foreground">एक पटक खोल्नुहोस्। त्यसपछि नयाँ अर्डर, सन्देश, तालिका र छुट्टीको सूचना यो पृष्ठ बन्द हुँदा पनि आउँछ।</p>}
        {state === 'blocked' && <p className="text-sm text-muted-foreground">यो वेबसाइटको सूचना रोकिएको छ। ब्राउजरको सेटिङमा गएर यो पृष्ठका लागि सूचना (Notifications) खोल्नुहोस् र पृष्ठ फेरि खोल्नुहोस्।</p>}
        {state === 'iphone' && <p className="text-sm text-muted-foreground">iPhone मा पहिला यो पृष्ठ Safari मा खोल्नुहोस्। Share थिचेर “Add to Home Screen” छान्नुहोस्। त्यसपछि होम स्क्रिनबाट MedGlow team खोलेर साइन इन गर्नुहोस् र त्यहाँ सूचना खोल्नुहोस्।</p>}
        {state === 'never' && <p className="text-sm text-muted-foreground">यो ब्राउजरमा सूचना आउँदैन। कृपया यो पृष्ठ Chrome मा खोल्नुहोस्।</p>}
        {error && <p role="alert" className="note-error mt-2">{error}</p>}
      </div>
      {state === 'off' && <button type="button" disabled={busy} onClick={() => change(switchPhoneOn)} className="btn btn-primary">{busy ? 'पर्खनुहोस्…' : 'सूचना खोल्नुहोस्'}</button>}
      {state === 'on' && <button type="button" disabled={busy} onClick={() => change(async () => { await switchPhoneOff(); return 'off' })} className="btn btn-outline">यो {place}मा बन्द गर्नुहोस्</button>}
    </section>
  )
}
