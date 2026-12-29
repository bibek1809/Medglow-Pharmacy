import { getSuperAdmin } from '@/lib/admin-auth'
import { nepalDay } from '@/lib/festivals'
import { getCachedProducts } from '@/lib/product-search'
import { canOrder } from '@/lib/product-types'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
const DAY = 86_400_000
const SETUP = 'The website numbers are not set up yet. Please run the script 20261230100000_website_numbers.sql in Supabase first.'

/** Visitors, page views and orders. Only for the super admin. */
export async function GET(request: Request) {
  if (!(await getSuperAdmin())) return Response.json({ error: 'Only the super admin can see this.' }, { status: 403 })
  const wanted = Number(new URL(request.url).searchParams.get('days'))
  const days = [1, 7, 30, 90].includes(wanted) ? wanted : 7
  const now = Date.now(), from = nepalDay(now - (days - 1) * DAY), before = nepalDay(now - (2 * days - 1) * DAY)
  const db = createAdminClient(), startOf = (day: string) => new Date(`${day}T00:00:00+05:45`).toISOString()
  const count = (table: string) => db.from(table).select('*', { count: 'exact', head: true })
  const [report, orders, erased, carts, messages, bookings, products] = await Promise.all([
    db.rpc('site_stats_report', { p_before: before, p_from: from }),
    db.from('order_log').select('*').gte('ordered_at', startOf(before)).order('ordered_at', { ascending: false }).limit(1000),
    db.from('order_log').select('*').gte('erased_at', startOf(from)).order('erased_at', { ascending: false }).limit(100),
    count('customer_carts').neq('items', '[]'),
    count('inquiries').gte('created_at', startOf(from)),
    count('camp_bookings').gte('created_at', startOf(from)),
    getCachedProducts().catch(() => []),
  ])
  const problem = report.error || orders.error || erased.error
  if (problem) return Response.json({ error: ['42P01', '42883', 'PGRST202', 'PGRST205'].includes(problem.code) ? SETUP : 'The numbers could not be loaded. Please try again.' }, { status: 503 })
  const names = new Map(products.map((product) => [product.slug, product.name]))
  const lists = ((report.data?.lists || []) as { kind: string; name: string; count: number }[]).map((row) => {
    const slug = row.kind === 'cart' ? row.name : row.kind === 'page' && row.name.startsWith('/products/') ? row.name.slice(10) : ''
    return { ...row, count: Number(row.count), ...(slug ? { product: names.get(slug) || slug } : {}) }
  })
  return Response.json({
    from, days: report.data?.days || [], lists, orders: orders.data || [], erased: erased.data || [],
    now: { carts: carts.count, messages: messages.count, bookings: bookings.count, products: products.length || null, soldOut: products.length ? products.filter((product) => !canOrder(product)).length : null },
  }, { headers: { 'Cache-Control': 'private, no-store' } })
}
