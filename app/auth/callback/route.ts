import { NextResponse, type NextRequest } from 'next/server'
import { safeNextPath } from '@/lib/account'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

/** Google sends the customer back here with a one-time code, which is exchanged for the login cookie. */
export async function GET(request: NextRequest) {
  const url = new URL(safeNextPath(request.nextUrl.searchParams.get('next')), request.nextUrl.origin)
  const code = request.nextUrl.searchParams.get('code')
  let signedIn = false
  if (code) {
    try {
      const supabase = await createClient()
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) throw error
      signedIn = true
    } catch (error) {
      console.error('Google sign-in did not finish', error instanceof Error ? error.message : 'unknown error')
    }
  }
  if (!signedIn) url.searchParams.set('login', 'failed')
  return NextResponse.redirect(url)
}
