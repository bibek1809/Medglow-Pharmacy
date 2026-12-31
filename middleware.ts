import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { countRequest, visitorKey } from '@/lib/rate-limit'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { siteConfig } from '@/lib/site-config'
import { fetchWithTimeout, supabaseAnonKey, supabaseUrl } from '@/lib/supabase/env'

const MINUTE = 60_000
const HOUR = 60 * MINUTE

// How many requests one visitor may send: [number, time]. The first rule that fits is used.
// Mobile networks in Nepal put many customers behind one address, so the limits leave room for several people.
const RATE_LIMIT_RULES: { name: string; matcher: RegExp; limits: [number, number][] }[] = [
  { name: 'admin-login', matcher: /^\/api\/admin\/login$/, limits: [[8, 15 * MINUTE]] },
  { name: 'admin', matcher: /^\/api\/admin\//, limits: [[240, MINUTE]] },
  // All employees share the internet address of the shop.
  { name: 'staff', matcher: /^\/api\/staff\//, limits: [[240, MINUTE]] },
  { name: 'inquiries', matcher: /^\/api\/inquiries$/, limits: [[5, MINUTE], [20, HOUR]] },
  { name: 'orders', matcher: /^\/api\/orders$/, limits: [[15, MINUTE], [150, HOUR]] },
  { name: 'chat', matcher: /^\/api\/chat$/, limits: [[20, MINUTE], [200, HOUR]] },
  { name: 'account', matcher: /^\/api\/account$/, limits: [[240, MINUTE]] },
  { name: 'camps', matcher: /^\/api\/camps$/, limits: [[40, MINUTE]] },
  { name: 'auth', matcher: /^\/auth\//, limits: [[60, MINUTE]] },
  { name: 'api', matcher: /^\/api\//, limits: [[120, MINUTE]] },
  { name: 'pages', matcher: /^\//, limits: [[600, MINUTE]] },
]

// Meta's servers call the webhook from shared IPs: never rate-limit it (it is protected by the signature check).
// These are not opened from our own pages, so they check the sender themselves: Meta by its signature, GitHub by its signed pass.
const OWN_SENDER_CHECK = ['/api/whatsapp/webhook', '/api/meta/webhook', '/api/photo-upload']

const RATE_LIMIT_EXEMPT = [/^\/api\/(whatsapp|meta)\/webhook$/]

// No form on the website sends more text than this. Only the admin uploads files.
const MAX_BODY_BYTES = 256 * 1024

function getRateLimitRule(pathname: string) {
  if (RATE_LIMIT_EXEMPT.some((pattern) => pattern.test(pathname))) return undefined
  return RATE_LIMIT_RULES.find((rule) => rule.matcher.test(pathname))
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

function tooManyRequestsResponse(limit: number, waitSeconds: number, isPage: boolean) {
  const wait = waitSeconds > 90 ? `${Math.ceil(waitSeconds / 60)} minutes` : `${waitSeconds} seconds`
  const error = `You are going very fast. Please wait ${wait} and try again.`
  const response = isPage
    ? new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Please wait | MedGlow Pharmacy</title><body style="font-family:sans-serif;max-width:28rem;margin:20vh auto;padding:0 1rem;text-align:center;color:#14213d"><h1 style="font-size:1.4rem">Please wait a moment</h1><p>${error}</p><p>Phone and WhatsApp: +977 9763259854</p></body></html>`, { status: 429, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
    : NextResponse.json({ error }, { status: 429 })
  response.headers.set('Cache-Control', 'no-store')
  response.headers.set('Retry-After', String(waitSeconds))
  response.headers.set('X-RateLimit-Limit', String(limit))
  return applyHeaders(response)
}

/** Renews the login before an admin or staff page opens, because pages themselves cannot save cookies. */
async function renewAdminLogin(request: NextRequest) {
  const url = supabaseUrl
  const key = supabaseAnonKey
  let response = NextResponse.next({ request })
  if (!url || !key || !request.cookies.getAll().some(({ name }) => name.startsWith('sb-'))) return response
  try {
    const supabase = createServerClient(url, key, {
      global: { fetch: fetchWithTimeout },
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
  const pathname = request.nextUrl.pathname
  const rule = getRateLimitRule(pathname)
  if (rule) {
    const visitor = visitorKey(request.headers)
    for (const [limit, windowMs] of rule.limits) {
      const wait = countRequest(`${rule.name}:${windowMs}:${visitor}`, limit, windowMs)
      if (wait) return tooManyRequestsResponse(limit, wait, rule.name === 'pages')
    }
  }

  // A login and a cart belong to one address, so www visitors always continue on the main one.
  const mainSite = new URL(siteConfig.url)
  if (request.headers.get('host') === `www.${mainSite.host}` && ['GET', 'HEAD'].includes(request.method) && !pathname.startsWith('/api/')) {
    // Only the path is taken over, so an odd address can never lead to another website.
    mainSite.pathname = pathname
    mainSite.search = request.nextUrl.search
    return applyHeaders(NextResponse.redirect(mainSite, 308))
  }

  // Anything that changes data must come from this website.
  const changesData = !['GET', 'HEAD', 'OPTIONS'].includes(request.method)
  if (pathname.startsWith('/api/') && changesData && !OWN_SENDER_CHECK.includes(pathname) && !isTrustedMutationOrigin(request)) {
    return applyHeaders(NextResponse.json({ error: 'Please use the MedGlow website for this.' }, { status: 403 }))
  }

  if (changesData && pathname.startsWith('/api/') && !pathname.startsWith('/api/admin/') && pathname !== '/api/photo-upload' && Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) {
    return applyHeaders(NextResponse.json({ error: 'This is too much text. Please send less.' }, { status: 413 }))
  }

  const isAdminPage = /^\/(admin|staff)(\/|$)/.test(pathname)
  const response = applyHeaders(isAdminPage ? await renewAdminLogin(request) : NextResponse.next())
  if (isAdminPage || /^\/api\/(admin|staff)\//.test(pathname)) {
    response.headers.set('Cache-Control', 'private, no-store')
    response.headers.set('X-Robots-Tag', 'noindex, nofollow')
  }
  return response
}

export const config = {
  // Pictures, videos and code files do not need these checks. One visit to the home page loads more than 100 of them.
  matcher: ['/((?!_next/static|_next/image|.*\\.(?:webp|jpg|jpeg|png|svg|ico|mp4|txt)$).*)'],
}
