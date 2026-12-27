import { unstable_cache } from 'next/cache'

// Vercel counts every time a page is made again (free: 200,000 parts a month, and one big page is 100 to 200 parts).
// So pages are kept for a week. They are made again earlier only when there is a reason:
//   - something was saved in Admin (lib/refresh-website.ts)
//   - a festival starts or ends, or a camp is over (renewWithin, at midnight in Nepal)
//   - the database or the photo storage did not answer, so the page may be incomplete (RETRY)

export const WEEK = 7 * 24 * 60 * 60
export const RETRY = 60

/** The page that is being made is made again after this many seconds, at the latest. */
export async function renewWithin(seconds: number) {
  if (!(seconds < WEEK)) return
  try { await unstable_cache(async () => true, ['page-life'], { revalidate: Math.max(RETRY, Math.ceil(seconds)) })() } catch { /* not inside a page */ }
}

/** Puts names on the page that is being made, so that Admin can renew only the pages with that name. */
export async function namePage(names: string[]) {
  try { await unstable_cache(async () => true, ['page-names', ...names], { tags: names })() } catch { /* not inside a page */ }
}

/** Seconds until this day starts in Nepal. "2027-01-02" -> 00:00 on 2 January. */
export const secondsUntil = (day: string, now = Date.now()) => (Date.parse(`${day}T00:00:00+05:45`) - now) / 1000
