import { getAdminUser as requireAdmin, getViewer } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/server'
import { adToBs, parseReportDate } from '@/lib/nepali-date'


const numericFields = ['total_sales','total_customers','offline_customers','online_customers','offline_sales','tiktok_customers','tiktok_sales','instagram_customers','instagram_sales','whatsapp_customers','whatsapp_sales','expenses'] as const

function clean(body: Record<string, unknown>) {
  const inputDate = typeof body.reportDate === 'string' ? body.reportDate : body.report_date
  const report_date = parseReportDate(inputDate, body.dateSystem)
  const values: Record<string, unknown> = { report_date, notes: typeof body.notes === 'string' ? body.notes.trim().slice(0, 2000) : null }
  for (const key of numericFields) {
    const value = Number(body[key] ?? 0)
    if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${key}`)
    values[key] = key.includes('customers') ? Math.floor(value) : Math.round(value * 100) / 100
  }
  return values
}

export async function GET() {
  if (!await getViewer()) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const { data, error } = await createAdminClient().from('admin_reports').select('*').order('report_date', { ascending: false })
  if (error) return Response.json({ error: 'The database did not answer. Please try again.' }, { status: 500 })
  const reports = (data ?? []).map((report) => ({ ...report, bs_date: adToBs(report.report_date) }))
  return Response.json({ reports })
}

export async function POST(req: Request) {
  const user = await requireAdmin()
  if (!user) return Response.json({ error: 'Admin access required' }, { status: 403 })
  let values: Record<string, unknown>
  try {
    values = clean(await req.json())
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Invalid report data' }, { status: 400 })
  }

  const { data, error } = await createAdminClient().from('admin_reports').upsert({ ...values, created_by: user.id, updated_at: new Date().toISOString() }, { onConflict: 'report_date' }).select().single()
  if (error) {
    console.error('Report upsert failed', error)
    return Response.json({ error: 'The report was not saved. Please try again.' }, { status: 500 })
  }
  return Response.json({ report: data })
}

export async function DELETE(req: Request) {
  if (!await requireAdmin()) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const { id } = await req.json().catch(() => ({}))
  if (typeof id !== 'string') return Response.json({ error: 'Report id is required' }, { status: 400 })
  const { error } = await createAdminClient().from('admin_reports').delete().eq('id', id)
  if (error) return Response.json({ error: 'The database did not answer. Please try again.' }, { status: 500 })
  return Response.json({ success: true })
}

export const PATCH = POST

type _NumericField = typeof numericFields[number]
void (0 as unknown as _NumericField)

/** Reporting endpoint intentionally keeps all writes server-side and admin-gated. */
export const dynamic = 'force-dynamic'
