import { renewWithin, RETRY, WEEK } from '@/lib/page-life'
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env'

/** Asks Supabase whether Google is switched on there. null means that it could not be checked. */
export async function isGoogleReady(keepFor = 300): Promise<boolean | null> {
  const url = supabaseUrl
  const key = supabaseAnonKey
  if (!url || !key) return null
  try {
    const options: RequestInit & { next: { revalidate: number } } = { headers: { apikey: key }, next: { revalidate: keepFor }, signal: AbortSignal.timeout(4000) }
    const response = await fetch(`${url.replace(/\/+$/, '')}/auth/v1/settings`, options)
    if (!response.ok) return null
    return (await response.json())?.external?.google === true
  } catch { return null }
}

/**
 * Customer sign-in with Google. The button appears by itself once Google is switched on in Supabase.
 * GOOGLE_LOGIN=on in Vercel always shows it, GOOGLE_LOGIN=off always hides it (see VERCEL_SETUP.md).
 */
export async function isGoogleLoginOn() {
  const setting = (process.env.GOOGLE_LOGIN || '').trim().toLowerCase()
  if (['on', 'true', 'yes', '1'].includes(setting)) return true
  if (['off', 'false', 'no', '0'].includes(setting)) return false
  return (await isGoogleReady()) === true
}

/** The same for the frame of every page. A page that was made while Supabase did not answer is made again soon. */
export async function isGoogleLoginOnPage() {
  if ((process.env.GOOGLE_LOGIN || '').trim()) return isGoogleLoginOn()
  const ready = await isGoogleReady(WEEK)
  if (ready === null) await renewWithin(RETRY)
  return ready === true
}

/** Only addresses inside this website are allowed after signing in. */
export function safeNextPath(value: string | null) {
  if (!value || !value.startsWith('/') || value.length > 500) return '/'
  try {
    const url = new URL(value, 'https://medglow.invalid')
    if (url.origin !== 'https://medglow.invalid' || /^\/(api|auth|admin)(\/|$)/.test(url.pathname)) return '/'
    return `${url.pathname}${url.search}`
  } catch { return '/' }
}

/** Like safeNextPath, but a sign-in that started on the admin or staff page returns there. */
export function signInTarget(value: string | null) {
  if (value && /^\/admin(\/|\?|$)/.test(value)) return '/admin'
  // Links in emails open one page of the staff portal, so that page opens after signing in.
  if (value && /^\/staff(\/|\?|$)/.test(value)) return safeNextPath(value).split('?')[0]
  return safeNextPath(value)
}

export type SavedItem = { id: string; slug: string; quantity: number }

/** Keeps only what a cart may hold: product, slug and an amount from 1 to 20. Prices are never taken from the browser. */
export function cleanItems(value: unknown): SavedItem[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 50).flatMap((item): SavedItem[] => {
    const { id, slug, quantity } = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    if (typeof id !== 'string' || typeof slug !== 'string' || !Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 20) return []
    return [{ id: id.slice(0, 80), slug: slug.slice(0, 200), quantity: Number(quantity) }]
  })
}
