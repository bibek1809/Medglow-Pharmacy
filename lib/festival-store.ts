import { unstable_cache } from 'next/cache'
import { FESTIVAL_IDS, festivalNow, isPercent, nepalDay, isOwnTheme, NO_CHANGES, type FestivalMode, type FestivalSettings, type OwnFestival } from '@/lib/festivals'
import { renewWithin, RETRY, secondsUntil, WEEK } from '@/lib/page-life'
import { isStoreReady, readFile, saveFile } from '@/lib/photo-store'

export const FESTIVALS_TAG = 'festivals'
const FILE = 'settings/festivals.json'
const DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const LONGEST = 45 // days
const record = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>

export const MOST_OWN = 30
const line = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

/** null when something is missing or wrong. */
export function cleanOwn(value: unknown): OwnFestival | null {
  const { id, name, greeting, theme, start, end, yearly } = record(value)
  const own = { id: String(id), name: line(name, 40), greeting: line(greeting, 80), theme: String(theme), start: String(start), end: String(end), yearly: yearly === true }
  if (!/^own-[a-z0-9]{8}$/.test(own.id) || !own.name || !isOwnTheme(own.theme) || !isRange(own.start, own.end)) return null
  return { ...own, greeting: own.greeting || `Happy ${own.name}` }
}

/** Keeps only known festivals, known modes, possible percentages and sensible dates. */
export function cleanSettings(value: unknown): FestivalSettings {
  const modes: FestivalSettings['modes'] = {}, percents: FestivalSettings['percents'] = {}, dates: FestivalSettings['dates'] = {}, own: OwnFestival[] = []
  const saved = record(value).own
  for (const item of Array.isArray(saved) ? saved.slice(0, MOST_OWN) : []) {
    const festival = cleanOwn(item)
    if (festival && !own.some(({ id }) => id === festival.id)) own.push(festival)
  }
  const ids = [...FESTIVAL_IDS, ...own.map(({ id }) => id)]
  for (const [id, mode] of Object.entries(record(record(value).modes))) if (ids.includes(id) && ['look', 'off'].includes(String(mode))) modes[id] = mode as FestivalMode
  for (const [id, percent] of Object.entries(record(record(value).percents))) if (ids.includes(id) && isPercent(percent)) percents[id] = percent
  for (const [key, days] of Object.entries(record(record(value).dates))) {
    if (!FESTIVAL_IDS.includes(key.replace(/-\d{4}$/, '')) || !Array.isArray(days)) continue
    const [start, end] = days.map(String)
    if (isRange(start, end)) dates[key] = [start, end]
  }
  return { modes, percents, dates, own }
}
export function isRange(start: string, end: string) {
  if (!DATE.test(start) || !DATE.test(end) || end < start) return false
  // 30 February does not exist, although it looks like a date.
  if ([start, end].some((day) => new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day)) return false
  return Date.parse(end) - Date.parse(start) <= LONGEST * 86_400_000
}

async function readSettings() {
  const file = await readFile(FILE)
  return cleanSettings(file ? JSON.parse(await file.text()) : null)
}
const cachedSettings = unstable_cache(readSettings, ['festivals-v3'], { revalidate: WEEK, tags: [FESTIVALS_TAG] })

let lastGood: FestivalSettings | null = null
/** null when the settings cannot be read. Then nothing is shown, because the team may have switched the festival off. */
export async function getFestivalSettings(fresh = false): Promise<FestivalSettings | null> {
  if (!isStoreReady()) return NO_CHANGES
  try {
    lastGood = fresh ? await readSettings() : await cachedSettings()
    return lastGood
  } catch (error) {
    console.error('Festival settings could not be read', error instanceof Error ? error.message : 'unknown error')
    await renewWithin(RETRY)
    return lastGood
  }
}
export async function getFestival() {
  const settings = await getFestivalSettings()
  if (!settings) { await renewWithin(RETRY); return null }
  const now = Date.now()
  const festival = festivalNow(settings, now)
  // The look and the prices change at midnight in Nepal, so the page is made again on the first day that is different.
  for (let days = 1; days <= 7; days += 1) {
    const day = nepalDay(now + days * 86_400_000)
    if (festivalNow(settings, now + days * 86_400_000)?.key === festival?.key) continue
    await renewWithin(secondsUntil(day, now))
    break
  }
  return festival
}
export async function saveFestivalSettings(settings: FestivalSettings) {
  await saveFile(FILE, JSON.stringify(settings), 'application/json')
  lastGood = settings
}
