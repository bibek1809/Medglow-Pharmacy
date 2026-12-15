/** Customer sign-in with Google. It stays hidden until GOOGLE_LOGIN=on is set in Vercel (see VERCEL_SETUP.md). */
export function isGoogleLoginOn() {
  return process.env.GOOGLE_LOGIN === 'on'
}

/** Only addresses inside this website are allowed after signing in. */
export function safeNextPath(value: string | null) {
  if (!value || !value.startsWith('/') || value.length > 500) return '/'
  try {
    const url = new URL(value, 'https://medglow.invalid')
    if (url.origin !== 'https://medglow.invalid' || /^\/(api|auth|admin)(\/|$)/.test(url.pathname)) return '/'
    return `${url.pathname}${url.search}`
  } catch { return '/' }
}

export type SavedItem = { id: string; slug: string; quantity: number }

/** Keeps only what a cart may hold: product, slug and an amount from 1 to 20. Prices are never taken from the browser. */
export function cleanItems(value: unknown): SavedItem[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, 50).flatMap((item): SavedItem[] => {
    const { id, slug, quantity } = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    if (typeof id !== 'string' || typeof slug !== 'string' || !Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 20) return []
    return [{ id: id.slice(0, 80), slug: slug.slice(0, 200), quantity: Number(quantity) }]
  })
}
