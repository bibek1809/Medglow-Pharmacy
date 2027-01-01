import { countLimits } from '@/lib/rate-limit'
import { allow, broken, fail, reply, type Person } from '@/lib/staff'
import { readAlerts } from '@/lib/team-alerts'
import { phoneAddress, publicKey, removePhone, savePhone, sendToPhones, SUPER_ADMIN } from '@/lib/push'

export const dynamic = 'force-dynamic'

/** The normal admin login is open on the shop computer, where nobody would know whose notifications they are. */
const ownerOf = (person: Person) => person.employee?.id || (person.roles ? SUPER_ADMIN : '')
const notForShop = () => fail('The shop login cannot get notifications. Please use your own login.', 403)

/** What the browser of a phone needs to switch notifications on. */
export async function GET(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const owner = ownerOf(access.person)
  if (!owner) return reply({ key: '', ask: false })
  try { return reply({ key: await publicKey(), ask: !(await readAlerts()).phoneOff.includes(owner) }) } catch (error) { return broken('phone key not read', error) }
}

/** Everybody switches only their own phone on or off. */
export async function POST(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const person = ownerOf(access.person)
  if (!person) return notForShop()
  const body = await request.json().catch(() => null)
  if (countLimits(`phone:${person}`, [[30, 3_600_000]])) return fail('That was very often. Please try again in an hour.', 429)
  try {
    if (body?.action === 'off') {
      if (typeof body.endpoint !== 'string' || body.endpoint.length > 1000) return fail('Invalid request.')
      await removePhone(person, body.endpoint)
      return reply({ success: true })
    }
    const address = body?.action === 'on' ? phoneAddress(body.phone) : null
    if (!address) return fail('This phone cannot get notifications.')
    await savePhone(person, address)
    // Only this answer shows that it really works, so the first notification goes out at once.
    const reached = await sendToPhones([person], { title: 'Notifications are on', body: 'New orders and messages for the team come to this phone.', url: '/staff/notifications', tag: 'on' })
    return reached.has(person) ? reply({ success: true }, 201) : fail('The notification did not reach this phone. Please try again.', 502)
  } catch (error) { return broken('phone not saved', error) }
}
