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
  const place = state && (/Android|iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1) ? 'phone' : 'computer'
  if (!state || (quiet && (state === 'on' || state === 'never'))) return null
  return (
    <section className={`panel flex flex-wrap items-center justify-between gap-3 ${quiet ? 'mt-4' : 'mb-4'}`}>
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="flex items-center gap-2 font-semibold"><Smartphone className="size-4" aria-hidden="true" />{state === 'on' ? `Notifications are on for this ${place}` : `Notifications on this ${place}`}</h2>
        {state === 'on' && <p className="text-sm text-muted-foreground">Everything for the team pops up here. You do not have to do anything else.</p>}
        {state === 'off' && <p className="text-sm text-muted-foreground">Turn them on once. Then new orders, messages, your schedule and your leave pop up, also when this page is closed.</p>}
        {state === 'blocked' && <p className="text-sm text-muted-foreground">Notifications are blocked for this website. Open the settings of your browser for this page, allow notifications and load the page again.</p>}
        {state === 'iphone' && <p className="text-sm text-muted-foreground">On an iPhone, first open this page in Safari. Press Share, then “Add to Home Screen”. Open MedGlow team from the home screen, sign in and turn notifications on there.</p>}
        {state === 'never' && <p className="text-sm text-muted-foreground">This browser cannot show notifications. Please open this page in Chrome.</p>}
        {error && <p role="alert" className="note-error mt-2">{error}</p>}
      </div>
      {state === 'off' && <button type="button" disabled={busy} onClick={() => change(switchPhoneOn)} className="btn btn-primary">{busy ? 'Please wait…' : 'Turn on notifications'}</button>}
      {state === 'on' && <button type="button" disabled={busy} onClick={() => change(async () => { await switchPhoneOff(); return 'off' })} className="btn btn-outline">Turn off on this {place}</button>}
    </section>
  )
}
