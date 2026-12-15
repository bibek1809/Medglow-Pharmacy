import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { signInTarget } from '@/lib/account'
import { siteConfig } from '@/lib/site-config'

// On medglowpharmacy.com.np Google sends people straight back to this website, so its sign-in page shows our
// own address instead of the Supabase one. Previews use the Supabase route, because Google only accepts
// return addresses that are listed in Google Cloud -> Clients -> Authorised redirect URIs.

/** Public, not a secret: it is part of every sign-in link. It must be the client ID saved in Supabase -> Providers -> Google. */
const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '150607515144-kv8tk2votm8f44evmdkri7decku2vv5j.apps.googleusercontent.com'
const site = new URL(siteConfig.url)

export const RETURN_PATH = '/auth/google/callback'
export const ATTEMPT_COOKIE = 'mg-google'
/** Google answers with a form from its own address, and browsers only send "none" cookies along with that. */
export const ATTEMPT_COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: 'none', path: RETURN_PATH, maxAge: 600 } as const

export const isOwnDomain = (host: string) => host === site.host
export const isWwwDomain = (host: string) => host === `www.${site.host}`

/** The Google address to open, and the cookie that proves the answer belongs to this browser. */
export function startGoogleSignIn(next: string) {
  const state = randomBytes(24).toString('hex')
  const nonce = randomBytes(24).toString('hex')
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: `${site.origin}${RETURN_PATH}`,
    response_type: 'id_token',
    response_mode: 'form_post',
    scope: 'openid email profile',
    prompt: 'select_account',
    state,
    // Google gets the fingerprint, Supabase compares it with the original.
    nonce: createHash('sha256').update(nonce).digest('hex'),
  }).toString()
  return { url: url.toString(), cookie: JSON.stringify({ state, nonce, next }) }
}

/** Reads the cookie. Returns the nonce only when the answer belongs to the sign-in that this browser started. */
export function readGoogleAttempt(cookie: string | undefined, state: unknown): { next: string; nonce: string | null } {
  try {
    const saved = JSON.parse(cookie || '') as Record<string, unknown>
    const next = signInTarget(typeof saved.next === 'string' ? saved.next : null)
    if (typeof saved.state !== 'string' || typeof saved.nonce !== 'string' || typeof state !== 'string') return { next, nonce: null }
    const expected = Buffer.from(saved.state)
    const received = Buffer.from(state)
    const matches = expected.length > 0 && expected.length === received.length && timingSafeEqual(expected, received)
    return { next, nonce: matches ? saved.nonce : null }
  } catch { return { next: '/', nonce: null } }
}
