import { countLimits, visitorKey } from '@/lib/rate-limit'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

const PAGES = ['', 'shop', 'products', 'brands', 'blog', 'camps', 'routine', 'how-to-order', 'contact', 'services', 'videos', 'career', 'account', 'terms', 'privacy-policy']
const SOURCES = ['Direct', 'Google', 'Facebook', 'Instagram', 'TikTok', 'WhatsApp', 'Other search', 'Other website']
const ROBOT = /bot|crawl|spider|slurp|preview|lighthouse|headless|facebookexternalhit|monitor/i
const nothing = () => new Response(null, { status: 204 })

/** Adds a few numbers to today's counters. It keeps no address, no name and no time of a visitor. A problem is never shown. */
export async function POST(request: Request) {
  if (!isTrustedMutationOrigin(request) || ROBOT.test(request.headers.get('user-agent') || 'bot')) return nothing()
  if (countLimits(`visit:${visitorKey(request.headers)}`, [[40, 60_000], [1500, 86_400_000]])) return nothing()
  const raw = await request.text().catch(() => '')
  if (raw.length > 8_000) return nothing()
  let body: { rows?: unknown; first?: unknown; from?: unknown; phone?: unknown } | null = null
  try { body = JSON.parse(raw) } catch { return nothing() }
  if (!body || !Array.isArray(body.rows)) return nothing()
  const rows: { k: string; n: string; c: number }[] = []
  for (const row of body.rows.slice(0, 20)) {
    const name = typeof row?.n === 'string' ? row.n : ''
    if (row?.k === 'page' && /^\/[a-z0-9/_-]{0,150}$/.test(name)) rows.push({ k: 'page', n: PAGES.includes(name.split('/')[1]) ? name.replace(/(.)\/$/, '$1') : '/other', c: 1 })
    else if (row?.k === 'cart' && /^[a-z0-9_-]{1,150}$/.test(name)) rows.push({ k: 'cart', n: name, c: 1 })
    else if (row?.k === 'checkout' || row?.k === 'chat') rows.push({ k: row.k, n: '', c: 1 })
  }
  if (!rows.length) return nothing()
  if (body.first === true) rows.push({ k: 'visitor', n: '', c: 1 }, { k: 'from', n: SOURCES.includes(String(body.from)) ? String(body.from) : 'Direct', c: 1 }, { k: 'device', n: body.phone === true ? 'Phone' : 'Computer or tablet', c: 1 })
  const day = new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10)
  const { error } = await createAdminClient().rpc('site_stats_add', { p_day: day, p_rows: rows })
  if (error) console.error('Visit could not be counted', error.code)
  return nothing()
}
