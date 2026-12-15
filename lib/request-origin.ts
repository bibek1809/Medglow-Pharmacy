const trustedOrigins = new Set([
  'https://medglowpharmacy.com',
  'https://medglowpharmacy.com.np',
  'https://www.medglowpharmacy.com.np',
  'https://www.medglowpharmacy.com',
  'http://localhost:3000',
])

export function isTrustedMutationOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  if (trustedOrigins.has(origin)) return true
  // The page and the API are on the same address. A browser sets both headers, so another website cannot fake this.
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host')
  try { if (host && new URL(origin).host === host) return true } catch { return false }
  // This project's own Vercel addresses: the deployment, its branch preview and the production domain.
  return [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL].some((host) => host && origin === `https://${host}`)
}
