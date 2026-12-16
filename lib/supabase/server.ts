import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { fetchWithTimeout, supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env'

/**
 * Especially important if using Fluid compute: Don't put this client in a
 * global variable. Always create a new client within each function when using
 * it.
 */
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

/** Scripts in the browser cannot read the login, and it is only sent over https. */
export const SESSION_COOKIE = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' } as const

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    supabaseUrl!,
    supabaseAnonKey!,
    {
      global: { fetch: fetchWithTimeout },
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, { ...options, ...SESSION_COOKIE }),
            )
          } catch {
            // The "setAll" method was called from a Server Component.
            // This can be ignored if you have proxy refreshing
            // user sessions.
          }
        },
      },
    },
  )
}

/**
 * Admin client using service role key to bypass RLS policies.
 * Use ONLY for server-side admin operations.
 */
export function createAdminClient() {
  return createSupabaseClient(
    supabaseUrl!,
    supabaseServiceRoleKey!,
    {
      global: { fetch: fetchWithTimeout },
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    },
  )
}
