// The website uses one Supabase project: the one connected in Vercel -> Storage (supabase-amber-jacket).
// Vercel also holds older sets that end in _2 and _3. They belong to other databases: do not use them.

export const supabaseUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
export const supabaseAnonKey = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

/** A slow database must not keep visitors waiting, or the website fills up with waiting requests and stops for everyone. */
export const fetchWithTimeout: typeof fetch = (input, init) => {
  const limit = AbortSignal.timeout(12_000)
  return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, limit]) : limit })
}
