import { put } from '@vercel/blob'
import { createClient } from '@/lib/supabase/server'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

const ADMIN_EMAIL = process.env.SUPABASE_ADMIN_EMAIL ?? 'pharmacymedglow@gmail.com'
export async function POST(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const { data, error } = await (await createClient()).auth.getUser()
  const user = data.user
  if (error || !user || (user.email !== ADMIN_EMAIL && user.app_metadata?.is_admin !== true)) {
    return Response.json({ error: 'Admin access required' }, { status: 403 })
  }
  const form = await request.formData()
  const file = form.get('file')
  if (!(file instanceof File) || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 4 * 1024 * 1024) {
    return Response.json({ error: 'Choose a JPEG, PNG or WebP image up to 4 MiB.' }, { status: 400 })
  }
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '').slice(0, 80) || 'product-image'
    const blob = await put(`catalog/${crypto.randomUUID()}-${safeName}`, file, { access: 'public', contentType: file.type, addRandomSuffix: false, allowOverwrite: false })
    return Response.json({ url: blob.url })
  } catch {
    return Response.json({ error: 'Image upload failed. Please try again.' }, { status: 503 })
  }
}
