import { NextResponse, type NextRequest } from 'next/server'
import { signInTarget } from '@/lib/account'
import { isAdminUser } from '@/lib/admin-auth'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/**
 * Google sends the customer back here with a one-time code, which is exchanged for the login cookie.
 * People on the admin list go to the admin portal, customers return to the page they came from.
 */
export async function GET(request: NextRequest) {
  const url = new URL(signInTarget(request.nextUrl.searchParams.get('next')), request.nextUrl.origin)
  const code = request.nextUrl.searchParams.get('code')
  let signedIn = false
  if (code) {
    try {
      const supabase = await createClient()
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) throw error
      if (isAdminUser(data.user)) return NextResponse.redirect(new URL('/admin', request.nextUrl.origin))
      signedIn = true
    } catch (error) {
      console.error('Google sign-in did not finish', error instanceof Error ? error.message : 'unknown error')
    }
  }
  if (!signedIn) url.searchParams.set('login', 'failed')
  else if (url.pathname === '/admin') url.searchParams.set('login', 'not-admin')
  return NextResponse.redirect(url)
}
