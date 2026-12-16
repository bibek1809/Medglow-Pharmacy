import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env'

// Mobile networks in Nepal put many customers behind one address, so the limits leave room for several people.
const RATE_LIMIT_RULES = [
  { matcher: /^\/api\/admin\/login$/, limit: 8, windowMs: 15 * 60_000 },
  { matcher: /^\/api\/admin\//, limit: 240, windowMs: 60_000 },
  { matcher: /^\/api\/inquiries$/, limit: 20, windowMs: 60_000 },
  { matcher: /^\/api\/orders$/, limit: 15, windowMs: 60_000 },
  { matcher: /^\/api\/chat$/, limit: 40, windowMs: 60_000 },
  { matcher: /^\/api\/account$/, limit: 240, windowMs: 60_000 },
  { matcher: /^\/api\/camps$/, limit: 40, windowMs: 60_000 },
  { matcher: /^\/auth\//, limit: 60, windowMs: 60_000 },
  { matcher: /^\/api\//, limit: 120, windowMs: 60_000 },
]

// Meta's servers call the webhook from shared IPs: never rate-limit it (it is protected by the signature check).
const RATE_LIMIT_EXEMPT = [/^\/api\/whatsapp\/webhook$/]

// No form on the website sends more text than this. Only the admin uploads files.
const MAX_BODY_BYTES = 256 * 1024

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
  if (rateLimitStore.size > 50_000) rateLimitStore.clear() // an attack from very many addresses must not fill the memory
  if (now - lastCleanup < CLEANUP_INTERVAL_MS) return
  for (const [key, value] of rateLimitStore.entries()) {
    if (now - value.firstRequestAt > 20 * 60_000) {
      rateLimitStore.delete(key)
    }
  }
  lastCleanup = now
}

// Only code, styles and connections from these places may run on the site.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com https://vercel.live${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data: https://vercel.live",
  "img-src 'self' data: blob: https:",
  `connect-src 'self' https://vercel.live${process.env.NODE_ENV === 'development' ? ' ws:' : ''}`,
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

/** Renews the admin login before an admin page opens, because pages themselves cannot save cookies. */
async function renewAdminLogin(request: NextRequest) {
  const url = supabaseUrl
  const key = supabaseAnonKey
  let response = NextResponse.next({ request })
  if (!url || !key || !request.cookies.getAll().some(({ name }) => name.startsWith('sb-'))) return response
  try {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, { ...options, httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' }))
        },
      },
    })
    await supabase.auth.getUser()
  } catch { /* the page shows the login form */ }
  return response
}

export async function middleware(request: NextRequest) {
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

  if (changesData && pathname.startsWith('/api/') && !pathname.startsWith('/api/admin/') && Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) {
    return applyHeaders(NextResponse.json({ error: 'This is too much text. Please send less.' }, { status: 413 }))
  }

  const isAdminPage = pathname === '/admin' || pathname.startsWith('/admin/')
  const response = applyHeaders(isAdminPage ? await renewAdminLogin(request) : NextResponse.next())
  if (isAdminPage || pathname.startsWith('/api/admin/')) {
    response.headers.set('Cache-Control', 'private, no-store')
    response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  }
  return response
}

export const config = {
  // Pictures, videos and code files do not need these checks. One visit to the home page loads more than 100 of them.
  matcher: ['/((?!_next/static|_next/image|.*\\.(?:webp|jpg|jpeg|png|svg|ico|mp4|txt)$).*)'],
}
