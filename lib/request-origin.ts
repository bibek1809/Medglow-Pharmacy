const trustedOrigins = new Set([
  'https://medglowpharmacy.com',
  'https://medglowpharmacy.com.np',
  'http://localhost:3000',
])

export function isTrustedMutationOrigin(request: Request) {
  const origin = request.headers.get('origin')
  if (!origin) return false
  if (trustedOrigins.has(origin)) return true
  const previewOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null
  return origin === previewOrigin
}
