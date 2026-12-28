// Festival offers start and end by themselves. Christmas, New Year and Maghe Sankranti have fixed dates. Holi, Teej,
// Dashain and Tihar follow the moon, so their dates are worked out for every year. Admin -> Festivals can switch
// one off or correct a date. This file has no secrets and no database: the server and the browser both use it.

export const THEMES = {
  christmas: { bar: '#14532d', soft: '#eef6f0', colours: ['#c0262d', '#efd08f', '#2f8f5b', '#ffffff'], fall: 'snow' },
  newyear: { bar: '#123a66', soft: '#eef3f9', colours: ['#efd08f', '#c0262d', '#7fb2e5', '#ffffff'], fall: 'paper' },
  sankranti: { bar: '#7c3f06', soft: '#fdf5e9', colours: ['#f2b441', '#8a5a2b', '#efd08f', '#c9762b'], fall: 'paper' },
  holi: { bar: '#6d1b63', soft: '#fbf0fa', colours: ['#e0337d', '#f2b134', '#2a9d74', '#3b7dd8'], fall: 'powder' },
  teej: { bar: '#8f1530', soft: '#fdf0f2', colours: ['#c0262d', '#2f8f5b', '#efd08f', '#e0637d'], fall: 'petal' },
  dashain: { bar: '#971b1e', soft: '#fdf1ee', colours: ['#c0262d', '#8fbf3f', '#f2b441', '#ffffff'], fall: 'kite' },
  tihar: { bar: '#6b2d06', soft: '#fff6e6', colours: ['#f08c1a', '#f7c52b', '#c0262d', '#8fbf3f'], fall: 'petal' },
} as const

/** What the team can choose for its own festivals: a picture and a colour. The theme is then written as "heart+pink". */
export const PICTURES = {
  christmas: ['Baubles', 'snow'], newyear: ['Flags', 'paper'], sankranti: ['Sweets', 'paper'], holi: ['Colour powder', 'powder'],
  teej: ['Bangles', 'petal'], dashain: ['Kites', 'kite'], tihar: ['Oil lamps', 'petal'], heart: ['Hearts', 'petal'],
  flower: ['Flowers', 'petal'], star: ['Stars', 'paper'], moon: ['Moon', 'paper'], leaf: ['Leaves', 'petal'],
} as const
export const COLOURS = {
  red: { bar: '#971b1e', soft: '#fdf1ee', colours: ['#c0262d', '#f2b441', '#e0637d', '#ffffff'] },
  pink: { bar: '#9d174d', soft: '#fdf0f5', colours: ['#e0337d', '#f7a8c4', '#c0262d', '#ffffff'] },
  orange: { bar: '#7c3f06', soft: '#fff6e6', colours: ['#f08c1a', '#f7c52b', '#c0262d', '#ffffff'] },
  gold: { bar: '#6b4e0a', soft: '#fdf8e8', colours: ['#e3b23c', '#8a5a2b', '#f7dc8b', '#c9762b'] },
  green: { bar: '#14532d', soft: '#eef6f0', colours: ['#2f8f5b', '#8fbf3f', '#efd08f', '#ffffff'] },
  blue: { bar: '#123a66', soft: '#eef3f9', colours: ['#3b7dd8', '#7fb2e5', '#efd08f', '#ffffff'] },
  purple: { bar: '#5b2182', soft: '#f6f0fb', colours: ['#8e44c4', '#c79be6', '#f2b134', '#ffffff'] },
} as const
export type PictureName = keyof typeof PICTURES
export type ColourName = keyof typeof COLOURS
/** One of the names in THEMES, or picture+colour. */
export type ThemeName = string
export type Look = { bar: string; soft: string; colours: readonly string[]; fall: string; picture: PictureName }

export function isOwnTheme(theme: string) {
  const [picture, colour, more] = theme.split('+')
  return more === undefined && Object.hasOwn(PICTURES, picture) && Object.hasOwn(COLOURS, colour ?? '')
}
export function lookOf(theme: ThemeName): Look {
  if (Object.hasOwn(THEMES, theme)) return { ...THEMES[theme as keyof typeof THEMES], picture: theme as PictureName }
  const [picture, colour] = (isOwnTheme(theme) ? theme : 'flower+blue').split('+') as [PictureName, ColourName]
  return { ...COLOURS[colour], fall: PICTURES[picture][1], picture }
}
export type FestivalMode = 'on' | 'look' | 'off'
/** start and end are days in Nepal, both included. */
export type Festival = { key: string; id: string; name: string; greeting: string; theme: ThemeName; start: string; end: string; mode: FestivalMode; percent: number; changed?: boolean; own?: OwnFestival }
/** A festival that the team made in Admin. A yearly one comes back on the same days every year. */
export type OwnFestival = { id: string; name: string; greeting: string; theme: ThemeName; start: string; end: string; yearly: boolean }
/** What the team changed: a mode or an offer percentage for a festival, other dates for one year, and its own festivals. */
export type FestivalSettings = { modes: Record<string, FestivalMode>; percents: Record<string, number>; dates: Record<string, [string, string]>; own: OwnFestival[] }
export const NO_CHANGES: FestivalSettings = { modes: {}, percents: {}, dates: {}, own: [] }

/** The offer when nobody changed it, and the most that can be chosen. Above 10% many products would be sold under their cost. */
export const NORMAL_PERCENT = 2
export const PERCENTS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
export const isPercent = (value: unknown): value is number => PERCENTS.includes(value as number)

const DAY = 86_400_000
const NEPAL = 345 * 60_000 // UTC+5:45
export const nepalDay = (time: number) => new Date(time + NEPAL).toISOString().slice(0, 10)
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)

/** Time of new moon number k (0 = 6 January 2000), good to about a quarter of an hour. After Meeus, Astronomical Algorithms. */
function newMoon(k: number) {
  const t = k / 1236.85, rad = Math.PI / 180
  const sun = (2.5534 + 29.1053567 * k) * rad, moon = (201.5643 + 385.81693528 * k) * rad, node = (160.7108 + 390.67050284 * k) * rad
  const day = 2451550.09766 + 29.530588861 * k + 0.00015437 * t * t - 0.4072 * Math.sin(moon) + 0.17241 * Math.sin(sun) + 0.01608 * Math.sin(2 * moon)
    + 0.01039 * Math.sin(2 * node) + 0.00739 * Math.sin(moon - sun) - 0.00514 * Math.sin(moon + sun) + 0.00208 * Math.sin(2 * sun)
  return (day - 2440587.5) * DAY
}
/** The last new moon before the sun changes sign. That is how the Nepali calendar names its months, also in years with 13 of them. */
function moonBefore(year: number, month: number, day: number) {
  const limit = Date.UTC(year, month - 1, 0) + day * DAY
  let k = Math.floor((year - 2000) * 12.3685) + 14
  while (newMoon(k) > limit) k -= 1
  return k
}

type Plan = { id: string; name: string; greeting: string; theme: ThemeName; days: (year: number) => [string, string] }
const PLANS: Plan[] = [
  { id: 'maghe-sankranti', name: 'Maghe Sankranti', greeting: 'Happy Maghe Sankranti', theme: 'sankranti', days: (year) => [`${year}-01-13`, `${year}-01-15`] },
  { id: 'holi', name: 'Holi', greeting: 'Happy Holi', theme: 'holi', days: (year) => { const full = nepalDay(newMoon(moonBefore(year, 3, 14.7)) + 14.77 * DAY); return [addDays(full, -3), addDays(full, 1)] } },
  { id: 'nepali-new-year', name: 'Nepali New Year', greeting: 'नयाँ वर्षको शुभकामना · Happy New Year', theme: 'newyear', days: (year) => [`${year}-04-12`, `${year}-04-15`] },
  { id: 'teej', name: 'Teej', greeting: 'Happy Teej', theme: 'teej', days: (year) => { const moon = nepalDay(newMoon(moonBefore(year, 9, 17.2))); return [addDays(moon, 1), addDays(moon, 5)] } },
  // From the eve of Ghatasthapana to the full moon.
  { id: 'dashain', name: 'Dashain', greeting: 'दशैंको शुभकामना · Happy Dashain', theme: 'dashain', days: (year) => { const moon = nepalDay(newMoon(moonBefore(year, 10, 17.7))); return [moon, addDays(moon, 15)] } },
  // Laxmi Puja is at the next new moon: from the eve of Kag Tihar to Bhai Tika.
  { id: 'tihar', name: 'Tihar', greeting: 'तिहारको शुभकामना · Happy Tihar', theme: 'tihar', days: (year) => { const moon = nepalDay(newMoon(moonBefore(year, 10, 17.7) + 1)); return [addDays(moon, -3), addDays(moon, 3)] } },
  { id: 'christmas', name: 'Christmas and New Year', greeting: 'Merry Christmas and a Happy New Year', theme: 'christmas', days: (year) => [`${year}-12-23`, `${year + 1}-01-01`] },
]
export const FESTIVAL_IDS = PLANS.map((plan) => plan.id)

/** The same festival a number of years later, just as long. */
function yearsLater(festival: OwnFestival, years: number): [string, string] {
  const start = new Date(`${festival.start}T00:00:00Z`)
  const day = new Date(Date.UTC(start.getUTCFullYear() + years, start.getUTCMonth(), start.getUTCDate())).toISOString().slice(0, 10)
  return [day, addDays(day, Math.round((Date.parse(festival.end) - Date.parse(festival.start)) / DAY))]
}
function comingOwn(own: OwnFestival, settings: FestivalSettings, today: string): Festival {
  const first = Number(own.start.slice(0, 4))
  let years = own.yearly ? Math.max(0, Number(today.slice(0, 4)) - 1 - first) : 0
  while (own.yearly && yearsLater(own, years)[1] < today) years += 1
  const [start, end] = yearsLater(own, years)
  return { key: `${own.id}-${start.slice(0, 4)}`, id: own.id, name: own.name, greeting: own.greeting, theme: own.theme, start, end, mode: settings.modes[own.id] || 'on', percent: settings.percents[own.id] || NORMAL_PERCENT, own }
}

/** Every festival once, running or coming next, the nearest one first. Finished ones of the team are last. */
export function comingFestivals(settings: FestivalSettings, now = Date.now()): Festival[] {
  const today = nepalDay(now), year = Number(today.slice(0, 4))
  const planned = PLANS.map(({ days, ...plan }) => {
    const years = [year - 1, year, year + 1].map((each): Festival => {
      const key = `${plan.id}-${each}`
      const [start, end] = settings.dates[key] || days(each)
      return { ...plan, key, start, end, mode: settings.modes[plan.id] || 'on', percent: settings.percents[plan.id] || NORMAL_PERCENT, changed: Boolean(settings.dates[key]) }
    })
    return years.find((festival) => festival.end >= today) || years[2]
  })
  const over = (festival: Festival) => Number(festival.end < today)
  return [...planned, ...settings.own.map((own) => comingOwn(own, settings, today))].sort((a, b) => over(a) - over(b) || a.start.localeCompare(b.start))
}

/** The festival that the website shows now, or null on an ordinary day. */
export function festivalNow(settings: FestivalSettings, now = Date.now()): Festival | null {
  const today = nepalDay(now)
  // When two meet, the one that started last is shown.
  return comingFestivals(settings, now).filter((festival) => festival.mode !== 'off' && festival.start <= today && today <= festival.end).pop() || null
}

/** "2027-10-29" -> "Friday 29 October" */
export function festivalDay(day: string, withYear = false) {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC', ...(withYear ? { year: 'numeric' as const } : {}) })
}

/**
 * The offer price in whole rupees: the chosen percentage under the normal price, or up to half a percent more (2 to 2.5).
 * Every product gets its own number, which stays the same during the whole festival. null when one rupee is already
 * more than that (under Rs. 40 at 2%).
 */
export function offerPrice(price: number | null, slug: string, key: string, percent = NORMAL_PERCENT) {
  if (price === null || price * (2 * percent + 1) < 200) return null
  let hash = 2166136261
  for (const letter of `${key}|${slug}`) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619) >>> 0
  const least = Math.ceil((price * percent) / 100), most = Math.floor((price * (2 * percent + 1)) / 200)
  return price - (most > least ? least + (hash % (most - least + 1)) : least)
}
