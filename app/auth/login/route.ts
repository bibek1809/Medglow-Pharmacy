import { NextResponse, type NextRequest } from 'next/server'
import { isGoogleLoginOn, isGoogleReady, signInTarget } from '@/lib/account'
import { ATTEMPT_COOKIE, ATTEMPT_COOKIE_OPTIONS, isOwnDomain, isWwwDomain, startGoogleSignIn } from '@/lib/google-sign-in'
import { siteConfig } from '@/lib/site-config'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

function back(request: NextRequest, next: string, reason: 'failed' | 'unavailable' = 'failed') {
  const url = new URL(next, request.nextUrl.origin)
  url.searchParams.set('login', reason)
  return NextResponse.redirect(url)
}

/** Sends the customer to Google. The secret part of the login stays in a cookie that scripts cannot read. */
export async function GET(request: NextRequest) {
  const next = signInTarget(request.nextUrl.searchParams.get('next'))
  if (!(await isGoogleLoginOn())) return back(request, next, 'unavailable')
  if ((await isGoogleReady()) === false) {
    console.error('Google sign-in is switched off in Supabase: Authentication -> Providers -> Google')
    return back(request, next, 'unavailable')
  }
  const host = request.nextUrl.host
  // The sign-in cookie belongs to one address, so www visitors continue on the main one.
  if (isWwwDomain(host)) return NextResponse.redirect(new URL(`/auth/login?next=${encodeURIComponent(next)}`, siteConfig.url))
  if (isOwnDomain(host)) {
    const { url, cookie } = startGoogleSignIn(next)
    const response = NextResponse.redirect(url)
    response.cookies.set(ATTEMPT_COOKIE, cookie, ATTEMPT_COOKIE_OPTIONS)
    return response
  }
  // Previews: Google answers through Supabase.
  try {
    const callback = new URL('/auth/callback', request.nextUrl.origin)
    callback.searchParams.set('next', next)
    const supabase = await createClient()
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: callback.toString(), queryParams: { prompt: 'select_account' } } })
    if (error || !data.url) throw error || new Error('No sign-in address')
    return NextResponse.redirect(data.url)
  } catch (error) {
    console.error('Google sign-in could not start', error instanceof Error ? error.message : 'unknown error')
    return back(request, next)
  }
}
