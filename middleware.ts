import { NextResponse, type NextRequest } from 'next/server'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

const RATE_LIMIT_RULES = [
  { matcher: /^\/api\/admin\/login$/, limit: 8, windowMs: 15 * 60_000 },
  { matcher: /^\/api\/admin\//, limit: 240, windowMs: 60_000 },
  { matcher: /^\/api\/inquiries$/, limit: 20, windowMs: 60_000 },
  { matcher: /^\/api\/orders$/, limit: 5, windowMs: 60_000 },
  { matcher: /^\/api\/orders\/track$/, limit: 10, windowMs: 60_000 },
  { matcher: /^\/api\/chat$/, limit: 20, windowMs: 60_000 },
  { matcher: /^\/api\//, limit: 40, windowMs: 60_000 },
]

// Meta's servers call the webhook from shared IPs: never rate-limit it (it is protected by the signature check).
const RATE_LIMIT_EXEMPT = [/^\/api\/whatsapp\/webhook$/]

const rateLimitStore = new Map<string, { count: number; firstRequestAt: number }>()
const CLEANUP_INTERVAL_MS = 10 * 60_000
let lastCleanup = Date.now()

function getClientIp(request: NextRequest) {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    return forwarded.split(',')[0].trim()
  }
  return request.headers.get('x-real-ip') || request.headers.get('cf-connecting-ip') || 'unknown'
}

function getRateLimitRule(pathname: string) {
  if (RATE_LIMIT_EXEMPT.some((pattern) => pattern.test(pathname))) return undefined
  return RATE_LIMIT_RULES.find((rule) => rule.matcher.test(pathname))
}

function cleanupStore() {
  const now = Date.now()
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return
  for (const [key, value] of rateLimitStore.entries()) {
    if (now - value.firstRequestAt > 20 * 60_000) {
      rateLimitStore.delete(key)
    }
  }
  lastCleanup = now
}

function supabaseOrigin() {
  try { return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || '').origin } catch { return '' }
}

// Only code, styles and connections from these places may run on the site.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com https://vercel.live${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com",
  "font-src 'self' data: https://cdnjs.cloudflare.com https://vercel.live",
  "img-src 'self' data: blob: https:",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co ${supabaseOrigin()} https://vercel.live${process.env.NODE_ENV === 'development' ? ' ws:' : ''}`,
  "frame-src 'self' https://vercel.live",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

function createSecurityHeaders() {
  return {
    'Content-Security-Policy': CONTENT_SECURITY_POLICY,
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'X-XSS-Protection': '1; mode=block',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'microphone=(), camera=(), geolocation=(), interest-cohort=()',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    'Cross-Origin-Opener-Policy': 'same-origin',
  }
}

function applyHeaders(response: NextResponse) {
  const headers = createSecurityHeaders()
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value)
  }
  return response
}

function tooManyRequestsResponse(limit: number, resetSeconds: number) {
  const response = NextResponse.json(
    {
      error: 'Too many requests',
      message: 'Rate limit exceeded. Please wait and try again.',
    },
    { status: 429 },
  )
  response.headers.set('Retry-After', String(resetSeconds))
  response.headers.set('X-RateLimit-Limit', String(limit))
  response.headers.set('X-RateLimit-Remaining', '0')
  response.headers.set('X-RateLimit-Reset', String(resetSeconds))
  return applyHeaders(response)
}

export function middleware(request: NextRequest) {
  cleanupStore()

  const pathname = request.nextUrl.pathname
  const rule = getRateLimitRule(pathname)
  if (rule) {
    const ip = getClientIp(request)
    const key = `${ip}:${rule.matcher}`
    const now = Date.now()
    const entry = rateLimitStore.get(key)

    if (!entry || now - entry.firstRequestAt > rule.windowMs) {
      rateLimitStore.set(key, { count: 1, firstRequestAt: now })
    } else {
      const nextCount = entry.count + 1
      if (nextCount > rule.limit) {
        const resetSeconds = Math.ceil((rule.windowMs - (now - entry.firstRequestAt)) / 1000)
        return tooManyRequestsResponse(rule.limit, resetSeconds)
      }
      rateLimitStore.set(key, { count: nextCount, firstRequestAt: entry.firstRequestAt })
    }
  }

  // Anything that changes data must come from this website. Meta's webhook is checked by its signature instead.
  const changesData = !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
  if (pathname.startsWith('/api/') && changesData && pathname !== '/api/whatsapp/webhook' && !isTrustedMutationOrigin(request)) {
    return applyHeaders(NextResponse.json({ error: 'Please use the MedGlow website for this.' }, { status: 403 }))
  }

  const response = applyHeaders(NextResponse.next())
  if (pathname.startsWith('/admin') || pathname.startsWith('/api/admin')) response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt).*)'],
}
