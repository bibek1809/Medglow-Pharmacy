import { put } from '@vercel/blob'
import { createClient } from '@/lib/supabase/server'
import { photoUrl } from '@/lib/product-photos'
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
  const slug = String(form.get('slug') || '')
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*(?:--obf)?$/.test(slug)) return Response.json({ error: 'Invalid product name in the file name.' }, { status: 400 })
  if (!(file instanceof File) || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 4 * 1024 * 1024) {
    return Response.json({ error: 'Choose a JPEG, PNG or WebP image up to 4 MiB.' }, { status: 400 })
  }
  try {
    const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const safeName = file.name.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9-]+/g, '-').slice(0, 60) || 'photo'
    const pathname = slug ? `products/${slug}.${extension}` : `catalog/${crypto.randomUUID()}-${safeName}.${extension}`
    const blob = await put(pathname, file, { access: 'private', contentType: file.type, addRandomSuffix: false, allowOverwrite: Boolean(slug) })
    return Response.json({ url: photoUrl(blob.pathname, blob.etag) })
  } catch (uploadError) {
    console.error('Product image upload failed', uploadError)
    return Response.json({ error: 'Image upload failed. Please try again.' }, { status: 503 })
  }
}
