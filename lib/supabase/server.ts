import { createServerClient } from '@supabase/ssr'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { isStaffTable, isStaffWork, staffCleanOld, staffTable } from '@/lib/staff-db'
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

/** Signs out on this device. The login cookies always go, also when Supabase is slow or does not answer. */
export async function signOutHere() {
  try {
    const supabase = await createClient()
    await Promise.race([supabase.auth.signOut({ scope: 'local' }), new Promise((done) => setTimeout(done, 4_000))])
  } catch { /* the cookies are removed below */ }
  const store = await cookies()
  for (const { name } of store.getAll()) if (name.startsWith('sb-')) store.set(name, '', { ...SESSION_COOKIE, maxAge: 0 })
}

/**
 * Admin client using service role key to bypass RLS policies.
 * Use ONLY for server-side admin operations.
 * The staff tables are in another database (lib/staff-db.ts). Without STAFF_DATABASE_URL everything is in Supabase.
 */
export function createAdminClient() {
  const client = createSupabaseClient(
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
  const from = client.from.bind(client), rpc = client.rpc.bind(client)
  client.from = ((table: string) => (isStaffTable(table) ? staffTable(table) : from(table))) as typeof client.from
  client.rpc = ((name: string, values?: Record<string, unknown>, ...rest: []) => (isStaffWork(name) ? staffCleanOld(String(values?.p_before)) : rpc(name, values, ...rest))) as typeof client.rpc
  return client
}
