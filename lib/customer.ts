import { isGoogleLoginOn } from '@/lib/account'
import { createClient } from '@/lib/supabase/server'

/** The customer who is signed in with Google, checked with Supabase on every call. */
export async function getCustomer() {
  if (!(await isGoogleLoginOn())) return null
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.getUser()
    return error || !data.user ? null : { supabase, user: data.user }
  } catch { return null }
}
