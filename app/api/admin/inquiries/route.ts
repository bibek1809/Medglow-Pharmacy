import { getAdminUser, getViewer } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/supabase/server'

export async function GET() {
  if (!(await getViewer())) return Response.json({ error: 'Admin access required' }, { status: 403 })

  const adminClient = createAdminClient()
  const { data, error: queryError } = await adminClient
    .from('inquiries')
    .select('*')
    .order('created_at', { ascending: false })

  if (queryError) {
    console.error('Admin data request failed', queryError.code, queryError.message)
    return Response.json({ error: 'The database did not answer. Please try again.' }, { status: 500 })
  }

  return Response.json({ inquiries: data })
}

export async function PATCH(req: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const { id, status } = body || {}

  if (!id || typeof status !== 'string') {
    return Response.json({ error: 'Missing inquiry id or status' }, { status: 400 })
  }

  const adminClient = createAdminClient()
  const { error: updateError } = await adminClient
    .from('inquiries')
    .update({ status, updated_at: new Date() })
    .eq('id', id)

  if (updateError) {
    console.error('Admin data request failed', updateError.code, updateError.message)
    return Response.json({ error: 'The database did not answer. Please try again.' }, { status: 500 })
  }

  return Response.json({ success: true })
}

export async function DELETE(req: Request) {
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })

  const body = await req.json().catch(() => null)
  const { id } = body || {}

  if (!id) {
    return Response.json({ error: 'Missing inquiry id' }, { status: 400 })
  }

  const adminClient = createAdminClient()
  const { error: deleteError } = await adminClient.from('inquiries').delete().eq('id', id)

  if (deleteError) {
    console.error('Admin data request failed', deleteError.code, deleteError.message)
    return Response.json({ error: 'The database did not answer. Please try again.' }, { status: 500 })
  }

  return Response.json({ success: true })
}
