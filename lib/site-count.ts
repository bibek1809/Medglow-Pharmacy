// Counts what visitors do on the website, for Admin -> Website numbers. Nothing here says who somebody is: only
// "one more view of this page". It is sent in one small message when the visitor leaves the page, to save requests.

export type CountKind = 'page' | 'cart' | 'checkout' | 'chat'
type Row = { k: CountKind; n: string }

const TEAM_KEY = 'medglow-team-browser' // the team's own visits are not counted
const VISIT_KEY = 'medglow-last-visit'
const MOST = 20
let waiting: Row[] = []

const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* storage is off */ } }

export function countOnSite(kind: CountKind, name = '') {
  waiting.push({ k: kind, n: name })
  if (waiting.length >= MOST) sendCounts()
}
export const isTeamBrowser = () => read(TEAM_KEY) === '1'
export const rememberTeamBrowser = () => write(TEAM_KEY, '1')

/** Where the visitor came from, as one word. */
export function cameFrom(referrer: string, ownHost: string, agent: string) {
  if (/tiktok|musical_ly|bytedance/i.test(agent)) return 'TikTok'
  if (/instagram/i.test(agent)) return 'Instagram'
  if (/FBAN|FBAV/i.test(agent)) return 'Facebook'
  let host = ''
  try { host = new URL(referrer).hostname.replace(/^www\./, '') } catch { /* no referrer */ }
  if (!host || host === ownHost.replace(/^www\./, '') || host === 'accounts.google.com') return 'Direct'
  if (/(^|\.)google\./.test(host)) return 'Google'
  if (/(^|\.)(facebook|fb)\.com$|^fb\.me$/.test(host)) return 'Facebook'
  if (/(^|\.)instagram\.com$/.test(host)) return 'Instagram'
  if (/(^|\.)tiktok\.com$/.test(host)) return 'TikTok'
  if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return 'WhatsApp'
  if (/(^|\.)(bing|duckduckgo|yahoo|yandex|ecosia)\./.test(host)) return 'Other search'
  return 'Other website'
}

export function sendCounts() {
  if (!waiting.length) return
  const rows = waiting; waiting = []
  if (isTeamBrowser()) return
  // One visitor a day for each browser. The day is only kept in the visitor's own browser.
  const today = new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10), first = read(VISIT_KEY) !== today
  if (first) write(VISIT_KEY, today)
  const body = JSON.stringify({ rows, ...(first ? { first: true, from: cameFrom(document.referrer, window.location.hostname, navigator.userAgent), phone: /Android|iPhone|iPod/i.test(navigator.userAgent) } : {}) })
  try { if (navigator.sendBeacon?.('/api/visit', body)) return } catch { /* then the normal way */ }
  fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => { /* only a number */ })
}
