import { revalidatePath, revalidateTag } from 'next/cache'
import { FESTIVALS_TAG } from '@/lib/festival-store'
import { STORED_PHOTOS_TAG } from '@/lib/stored-photos'

/** Public pages are kept ready for a few minutes. Call this after an admin change so visitors see it at once. */
export function refreshWebsite() {
  revalidateTag(STORED_PHOTOS_TAG, { expire: 0 })
  revalidateTag(FESTIVALS_TAG, { expire: 0 })
  revalidatePath('/', 'layout')
}
