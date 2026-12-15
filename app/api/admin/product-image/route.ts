import { put } from '@vercel/blob'
import { getAdminUser } from '@/lib/admin-auth'
import { photoUrl } from '@/lib/product-photos'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

/** Checks the first bytes, because a file name or type can lie. */
async function looksLikeImage(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const starts = (...values: number[]) => values.every((value, index) => bytes[index] === value)
  if (file.type === 'image/jpeg') return starts(0xff, 0xd8, 0xff)
  if (file.type === 'image/png') return starts(0x89, 0x50, 0x4e, 0x47)
  return starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
}

export async function POST(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!(await getAdminUser())) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const form = await request.formData()
  const file = form.get('file')
  const slug = String(form.get('slug') || '')
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*(?:--obf)?$/.test(slug)) return Response.json({ error: 'Invalid product name in the file name.' }, { status: 400 })
  if (!(file instanceof File) || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 4 * 1024 * 1024) {
    return Response.json({ error: 'Choose a JPEG, PNG or WebP image up to 4 MiB.' }, { status: 400 })
  }
  if (!(await looksLikeImage(file))) return Response.json({ error: 'This file is not a real photo.' }, { status: 400 })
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
