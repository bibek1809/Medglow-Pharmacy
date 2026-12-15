import { isAdminUser } from '@/lib/admin-auth'
import { createClient } from '@/lib/supabase/server'

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const { email, password } = body || {}

  if (typeof email !== 'string' || typeof password !== 'string' || !email || !password || email.length > 254 || password.length > 200) {
    return Response.json({ error: 'Email and password are required' }, { status: 400 })
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    console.error('Admin login failed', error.status, error.code)
    if (!error.status || error.status >= 500) return Response.json({ error: 'Sign-in is not available right now. Please try again.' }, { status: 503 })
    return Response.json({ error: 'Wrong email or password.' }, { status: 401 })
  }

  if (!data?.session?.access_token) {
    return Response.json({ error: 'Could not log in. Please try again.' }, { status: 401 })
  }

  // A customer account must never end up inside the admin area.
  if (!isAdminUser(data.user)) {
    await supabase.auth.signOut({ scope: 'local' })
    return Response.json({ error: 'Wrong email or password.' }, { status: 401 })
  }

  return Response.json({ success: true })
}
