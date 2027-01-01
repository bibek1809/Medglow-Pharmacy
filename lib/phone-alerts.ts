// The browser part of the phone notifications (lib/push.ts sends them, public/staff-sw.js shows them).
import { adminFetch } from '@/lib/admin-client'

const SCOPE = '/staff'
/** The day on which the question was answered with "Not now" in this browser: it comes again the next day. Logging out forgets it, so the next person is asked too. */
export const ASKED = 'medglow-phone-asked'
const CHANGED = 'medglow-phone'
/** Every button on the page shows the same. */
export function onPhoneChange(look: () => void) { window.addEventListener(CHANGED, look); return () => window.removeEventListener(CHANGED, look) }
const changed = () => window.dispatchEvent(new Event(CHANGED))

export type PhoneState = 'on' | 'off' | 'blocked' | 'iphone' | 'never'

const registration = async () => ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration(SCOPE) : undefined)
const subscription = async () => (await registration())?.pushManager?.getSubscription() || null

export async function phoneState(): Promise<PhoneState> {
  const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return iphone ? 'iphone' : 'never'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && await subscription() ? 'on' : 'off'
}

export async function switchPhoneOn(): Promise<PhoneState> {
  // The question of the phone must come directly after the tap, so nothing waits before it.
  if (await Notification.requestPermission() !== 'granted') return Notification.permission === 'denied' ? 'blocked' : 'off'
  const { key } = await adminFetch<{ key: string }>('/api/staff/phone')
  const worker = await navigator.serviceWorker.register('/staff-sw.js', { scope: SCOPE, updateViaCache: 'none' })
  await ready(worker)
  await (await worker.pushManager.getSubscription())?.unsubscribe() // an old one may belong to somebody else
  const made = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }).catch(() => { throw new Error('This browser did not allow notifications. Please try it in Chrome.') })
  try { await adminFetch('/api/staff/phone', { method: 'POST', body: { action: 'on', phone: made.toJSON() } }) } catch (problem) { await made.unsubscribe().catch(() => undefined); throw problem }
  changed()
  return 'on'
}
function ready(worker: ServiceWorkerRegistration) {
  const starting = worker.installing || worker.waiting
  if (worker.active || !starting) return Promise.resolve()
  return new Promise<void>((done) => starting.addEventListener('statechange', () => { if (starting.state === 'activated') done() }))
}

export async function switchPhoneOff() {
  const old = await subscription()
  if (!old) return
  await old.unsubscribe()
  await adminFetch('/api/staff/phone', { method: 'POST', body: { action: 'off', endpoint: old.endpoint } }).catch(() => undefined) // the next message finds out by itself
}

/** After logging out nobody may read the orders on this phone any more. */
export const forgetPhone = async () => { try { localStorage.removeItem(ASKED); await Promise.race([switchPhoneOff(), new Promise((done) => setTimeout(done, 4_000))]) } catch { /* logging out goes on */ } }
