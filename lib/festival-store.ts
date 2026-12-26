import { unstable_cache } from 'next/cache'
import { FESTIVAL_IDS, festivalNow, NO_CHANGES, type FestivalMode, type FestivalSettings } from '@/lib/festivals'
import { isStoreReady, readFile, saveFile } from '@/lib/photo-store'

export const FESTIVALS_TAG = 'festivals'
const FILE = 'settings/festivals.json'
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const LONGEST = 45 // days
const record = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>

/** Keeps only known festivals, known modes and sensible dates. */
export function cleanSettings(value: unknown): FestivalSettings {
  const modes: FestivalSettings['modes'] = {}, dates: FestivalSettings['dates'] = {}
  for (const [id, mode] of Object.entries(record(record(value).modes))) if (FESTIVAL_IDS.includes(id) && ['look', 'off'].includes(String(mode))) modes[id] = mode as FestivalMode
  for (const [key, days] of Object.entries(record(record(value).dates))) {
    if (!FESTIVAL_IDS.includes(key.replace(/-\d{4}$/, '')) || !Array.isArray(days)) continue
    const [start, end] = days.map(String)
    if (isRange(start, end)) dates[key] = [start, end]
  }
  return { modes, dates }
}
export function isRange(start: string, end: string) {
  if (!DATE.test(start) || !DATE.test(end) || end < start) return false
  return Date.parse(end) - Date.parse(start) <= LONGEST * 86_400_000
}

async function readSettings() {
  const file = await readFile(FILE)
  return cleanSettings(file ? JSON.parse(await file.text()) : null)
}
const cachedSettings = unstable_cache(readSettings, ['festivals-v1'], { revalidate: 60 * 60, tags: [FESTIVALS_TAG] })

let lastGood: FestivalSettings | null = null
/** null when the settings cannot be read. Then nothing is shown, because the team may have switched the festival off. */
export async function getFestivalSettings(fresh = false): Promise<FestivalSettings | null> {
  if (!isStoreReady()) return NO_CHANGES
  try {
    lastGood = fresh ? await readSettings() : await cachedSettings()
    return lastGood
  } catch (error) {
    console.error('Festival settings could not be read', error instanceof Error ? error.message : 'unknown error')
    return lastGood
  }
}
export async function getFestival() {
  const settings = await getFestivalSettings()
  return settings && festivalNow(settings)
}
export async function saveFestivalSettings(settings: FestivalSettings) {
  await saveFile(FILE, JSON.stringify(settings), 'application/json')
  lastGood = settings
}
