// Counts requests in the memory of one server. Vercel can run several servers, so the rate limit rule in the
// Vercel Firewall is the first wall, and this is the second one.

type Counter = { count: number; startedAt: number; windowMs: number }

const MAX_COUNTERS = 50_000
const counters = new Map<string, Counter>()

/** An attack from very many addresses must not fill the memory. The oldest counters go first, so a newer one is not lost. */
function makeRoom(now: number) {
  if (counters.size < MAX_COUNTERS) return
  for (const [key, counter] of counters) {
    if (now - counter.startedAt >= counter.windowMs) counters.delete(key)
  }
  if (counters.size < MAX_COUNTERS) return
  let extra = MAX_COUNTERS / 10
  for (const key of counters.keys()) {
    if (extra-- <= 0) break
    counters.delete(key)
  }
}

/** Counts one request. Returns 0 when it is allowed, or the number of seconds to wait. */
export function countRequest(key: string, limit: number, windowMs: number, now = Date.now()) {
  const counter = counters.get(key)
  if (!counter || now - counter.startedAt >= windowMs) {
    counters.delete(key) // a new window moves to the end of the list
    makeRoom(now)
    counters.set(key, { count: 1, startedAt: now, windowMs })
    return 0
  }
  counter.count += 1
  return counter.count > limit ? Math.max(1, Math.ceil((counter.startedAt + windowMs - now) / 1000)) : 0
}

/** Counts one request against several limits: [number, time]. Returns the seconds to wait, or 0. A refused request does not use up the longer limits. */
export function countLimits(key: string, limits: [number, number][]) {
  for (const [limit, windowMs] of limits) {
    const wait = countRequest(`${key}:${windowMs}`, limit, windowMs)
    if (wait) return wait
  }
  return 0
}

/** One visitor. An IPv6 connection owns a whole /64 block of addresses, so the block counts as one visitor. */
export function visitorKey(headers: Headers) {
  const ip = (headers.get('x-forwarded-for')?.split(',')[0] || headers.get('x-real-ip') || 'unknown').trim().toLowerCase()
  if (!ip.includes(':') || ip.includes('.')) return ip
  const [start, end] = ip.split('::')
  const first = start ? start.split(':') : []
  const last = end ? end.split(':') : []
  const groups = end === undefined ? first : [...first, ...Array(Math.max(0, 8 - first.length - last.length)).fill('0'), ...last]
  return groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')
}
