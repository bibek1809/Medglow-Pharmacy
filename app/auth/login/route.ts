import { NextResponse, type NextRequest } from 'next/server'
import { isGoogleLoginOn, isGoogleReady, safeNextPath } from '@/lib/account'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

function back(request: NextRequest, next: string, reason: 'failed' | 'unavailable' = 'failed') {
  const url = new URL(next, request.nextUrl.origin)
  url.searchParams.set('login', reason)
  return NextResponse.redirect(url)
}

/** Sends the customer to Google. The secret part of the login stays in a cookie that scripts cannot read. */
export async function GET(request: NextRequest) {
  const next = safeNextPath(request.nextUrl.searchParams.get('next'))
  if (!(await isGoogleLoginOn())) return back(request, next, 'unavailable')
  if ((await isGoogleReady()) === false) {
    console.error('Google sign-in is switched off in Supabase: Authentication -> Providers -> Google')
    return back(request, next, 'unavailable')
  }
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
