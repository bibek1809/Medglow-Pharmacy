import { getTeamMember } from '@/lib/admin-auth'
import { fold, placeName, type Place } from '@/lib/delivery-places'
import { changeDelivery, COURIER_PLACES, isCharge, MOST_CHARGE, MOST_OWN, readDelivery, type DeliverySettings } from '@/lib/delivery-store'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

export const dynamic = 'force-dynamic'
const PRIVATE = { headers: { 'Cache-Control': 'private, no-store' } }
const bad = (error: string, status = 400) => Response.json({ error }, { status, ...PRIVATE })
const WRONG_CHARGE = `Write the charge in whole rupees, from 0 to ${MOST_CHARGE}.`
const GONE = 'This place is not in the list any more. Reload the page.'
const line = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')
const same = (a: Place, b: Place) => fold(a[1]) === fold(b[1]) && fold(a[3]) === fold(b[3])

// Everybody in the team may change this page: admins and all employees. The name of the last person stays with each place.
async function save(change: (settings: DeliverySettings) => string | void) {
  try {
    const { settings, problem } = await changeDelivery(change)
    return problem ? bad(problem, 409) : Response.json(settings, PRIVATE)
  } catch (error) {
    console.error('Delivery settings could not be saved', error instanceof Error ? error.message : 'unknown error')
    return bad('This could not be saved. Please try again.', 503)
  }
}
async function start(request: Request) {
  if (!isTrustedMutationOrigin(request)) return bad('Untrusted request origin', 403)
  const member = await getTeamMember()
  if (!member) return bad('Please log in first.', 403)
  const body = await request.json().catch(() => null)
  return { body: (body && typeof body === 'object' ? body : {}) as Record<string, unknown>, stamp: { by: member.user.email || 'team', at: new Date().toISOString() } }
}

export async function GET() {
  if (!(await getTeamMember())) return bad('Please log in first.', 403)
  try { return Response.json(await readDelivery(), PRIVATE) } catch { return bad('The delivery places could not be opened. Please try again.', 503) }
}

/** Adds a place of the shop, or changes one when its code is sent. */
export async function POST(request: Request) {
  const started = await start(request)
  if (started instanceof Response) return started
  const { body, stamp } = started
  const name = line(body.name, 60), wanted = line(body.district, 40)
  // The same spelling as in the list, so that a district has only one name.
  const district = COURIER_PLACES.find((place) => fold(place[3]) === fold(wanted))?.[3] || wanted, municipality = line(body.municipality, 60) || name
  const areas = line(body.areas, 300).split(',').map((area) => area.trim()).filter(Boolean).join(', ')
  if (name.length < 2 || district.length < 3) return bad('Write the name of the place and its district.')
  // Customers search in English letters.
  if (!/[a-z]{2}/i.test(name) || !/[a-z]{3}/i.test(district)) return bad('Please write the place and the district in English letters.')
  if (body.charge !== null && body.charge !== undefined && !isCharge(body.charge)) return bad(WRONG_CHARGE)
  return save((settings) => {
    const old = body.code ? settings.own.find(([code]) => code === body.code) : undefined
    if (body.code && !old) return GONE
    if (!old && settings.own.length >= MOST_OWN) return `You can keep ${MOST_OWN} places of your own. Delete an old one first.`
    const place: Place = [old?.[0] || `MY-${crypto.randomUUID().slice(0, 8)}`, name, municipality, district, areas]
    const twin = [...settings.own, ...COURIER_PLACES].find((item) => item[0] !== place[0] && same(item, place))
    if (twin) return `${placeName(twin)} is already in the list. Search for it and change it there.`
    if (old) settings.own[settings.own.indexOf(old)] = place
    else settings.own.unshift(place)
    const { off } = settings.changes[place[0]] || {}
    settings.changes[place[0]] = { ...(isCharge(body.charge) ? { charge: body.charge } : {}), ...(off ? { off } : {}), ...stamp }
  })
}

/** Sets the charge of one or many places (null takes it away), or switches one place off and on. */
export async function PATCH(request: Request) {
  const started = await start(request)
  if (started instanceof Response) return started
  const { body, stamp } = started
  const codes = [...new Set(Array.isArray(body.codes) ? body.codes.slice(0, 1000).map(String) : [])]
  if (!codes.length) return bad('Choose a place first.')
  if (body.charge === undefined && typeof body.off !== 'boolean') return bad('Nothing to change.')
  if (body.charge !== undefined && body.charge !== null && !isCharge(body.charge)) return bad(WRONG_CHARGE)
  return save((settings) => {
    const known = new Set([...settings.own, ...COURIER_PLACES].map(([code]) => code))
    if (codes.some((code) => !known.has(code))) return GONE
    for (const code of codes) {
      const before = settings.changes[code], charge = body.charge === undefined ? before?.charge : body.charge, off = typeof body.off === 'boolean' ? body.off : before?.off
      settings.changes[code] = { ...(isCharge(charge) ? { charge } : {}), ...(off ? { off: true as const } : {}), ...stamp }
    }
  })
}

/** Deletes a place that the shop added. Places of the courier can only be switched off. */
export async function DELETE(request: Request) {
  const started = await start(request)
  if (started instanceof Response) return started
  return save((settings) => {
    if (!settings.own.some(([code]) => code === started.body.code)) return GONE
    settings.own = settings.own.filter(([code]) => code !== started.body.code)
    delete settings.changes[String(started.body.code)]
  })
}
