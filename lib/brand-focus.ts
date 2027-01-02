import { cache } from 'react'
import { RETRY, renewWithin } from '@/lib/page-life'
import { isStoreReady, readFile, saveFile } from '@/lib/photo-store'

// The brands that the home page shows in their own section. An admin chooses them in Admin -> Brands. Without a choice there is no section.
const FILE = 'settings/brands.json'
export const MOST_FOCUS = 6
const clean = (value: unknown) => [...new Set((Array.isArray(value) ? value : []).map(String).filter((slug) => /^[a-z0-9-]{1,80}$/.test(slug)))].slice(0, MOST_FOCUS)

export async function readFocusBrands() {
  if (!isStoreReady()) return []
  const file = await readFile(FILE)
  return clean(file ? JSON.parse(await file.text())?.focus : null)
}
/** For the home page: it opens also when the storage does not answer. */
export const getFocusBrands = cache(async () => {
  try { return await readFocusBrands() } catch { await renewWithin(RETRY); return [] }
})
export async function saveFocusBrands(value: unknown) {
  const focus = clean(value)
  await saveFile(FILE, JSON.stringify({ focus }), 'application/json')
  return focus
}
