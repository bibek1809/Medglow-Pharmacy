import { getProductEditor } from '@/lib/admin-auth'
import { imageType } from '@/lib/image-type'
import { saveFile } from '@/lib/photo-store'
import { photoUrl } from '@/lib/product-photos'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

export async function POST(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  const editor = await getProductEditor()
  if (!editor) return Response.json({ error: 'Admin access required' }, { status: 403 })
  const form = await request.formData()
  const file = form.get('file')
  const slug = String(form.get('slug') || '')
  // A file with a product name replaces the photo in the storage itself. Only admins upload many photos like that.
  if (slug && !editor.admin) return Response.json({ error: 'Only an admin can upload many photos at once.' }, { status: 403 })
  if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*(?:--obf)?$/.test(slug)) return Response.json({ error: 'Invalid product name in the file name.' }, { status: 400 })
  if (!(file instanceof File) || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 4 * 1024 * 1024) {
    return Response.json({ error: 'Choose a JPEG, PNG or WebP image up to 4 MiB.' }, { status: 400 })
  }
  if (imageType(await file.arrayBuffer())?.type !== file.type) return Response.json({ error: 'This file is not a real photo.' }, { status: 400 })
  try {
    const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const safeName = file.name.replace(/\.[^.]*$/, '').replace(/[^a-zA-Z0-9-]+/g, '-').slice(0, 60) || 'photo'
    const pathname = slug ? `products/${slug}.${extension}` : `catalog/${crypto.randomUUID()}-${safeName}.${extension}`
    const version = await saveFile(pathname, await file.arrayBuffer(), file.type, Boolean(slug))
    return Response.json({ url: photoUrl(pathname, version) })
  } catch (uploadError) {
    console.error('Product image upload failed', uploadError)
    return Response.json({ error: 'Image upload failed. Please try again.' }, { status: 503 })
  }
}
