import { revalidatePath, revalidateTag } from 'next/cache'
import { BLOB_PHOTOS_TAG } from '@/lib/blob-photos'

/** Public pages are kept ready for a few minutes. Call this after an admin change so visitors see it at once. */
export function refreshWebsite() {
  revalidateTag(BLOB_PHOTOS_TAG, { expire: 0 })
  revalidatePath('/', 'layout')
}
