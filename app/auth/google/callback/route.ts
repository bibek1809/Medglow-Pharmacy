import { NextResponse, type NextRequest } from 'next/server'
import { homeAfterSignIn } from '@/lib/admin-auth'
import { ATTEMPT_COOKIE, ATTEMPT_COOKIE_OPTIONS, readGoogleAttempt } from '@/lib/google-sign-in'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** 303 turns Google's form into a normal page visit. The one-time cookie is removed. */
function finish(request: NextRequest, path: string, login?: 'failed' | 'not-admin') {
  const url = new URL(path, request.nextUrl.origin)
  if (login) url.searchParams.set('login', login)
  const response = NextResponse.redirect(url, 303)
  response.cookies.set(ATTEMPT_COOKIE, '', { ...ATTEMPT_COOKIE_OPTIONS, maxAge: 0 })
  return response
}

/**
 * Google sends the customer back here with a signed ID token. Supabase checks the signature, our client ID and the
 * nonce, and then starts the login. Admins go to the admin portal and employees to their staff page, customers return to the page they came from.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null)
  const { next, nonce } = readGoogleAttempt(request.cookies.get(ATTEMPT_COOKIE)?.value, form?.get('state'))
  const token = form?.get('id_token')
  if (!nonce || typeof token !== 'string' || !token) {
    console.error('Google sign-in did not finish', nonce ? 'Google sent no token' : 'the answer does not belong to this browser')
    return finish(request, next, 'failed')
  }
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })
    if (error) throw error
    const home = homeAfterSignIn(data.user, next)
    if (home) return finish(request, home)
    return finish(request, next, /^\/(admin|staff)(\/|$)/.test(next) ? 'not-admin' : undefined)
  } catch (error) {
    console.error('Google sign-in did not finish', error instanceof Error ? error.message : 'unknown error')
    return finish(request, next, 'failed')
  }
}

/** Someone opened this address by hand. */
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL('/', request.nextUrl.origin))
}
