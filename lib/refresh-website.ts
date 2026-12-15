import { revalidatePath } from 'next/cache'

/** Public pages are kept ready for a few minutes. Call this after an admin change so visitors see it at once. */
export function refreshWebsite() {
  revalidatePath('/', 'layout')
}
