import { countLimits } from '@/lib/rate-limit'
import { allow, broken, fail, isId, personName, reply, type Person } from '@/lib/staff'
import { peopleWithPhone } from '@/lib/push'
import { changeAlerts, isSilent, markSeen, readAlerts, readSeen, readTeam, sendNotice } from '@/lib/team-alerts'
import { isWhatsAppConfigured } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

const MOST_LETTERS = 700
/** A head and the super admin. The admin login is open on the shop computer, so nobody would know who wrote. */
const mayNotify = (person: Person) => person.roles || person.employee?.level === 'head'

/** Who gets alerts on WhatsApp is switched by a head or an admin only. */
const maySwitch = (person: Person) => person.admin || mayNotify(person)

/**
 * Who gets what. Everybody sees only their own; a head and the admins see all. The messages for the whole team are its group:
 * everybody reads them. A message for some people is only shown to them, and who got it how only to a head and the admins.
 */
export async function GET(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person } = access
  try {
    const [team, { on, mailOff, phoneOff, notices }, devices] = await Promise.all([readTeam(), readAlerts(), peopleWithPhone()])
    const maySend = mayNotify(person), mayAll = maySwitch(person), shown = mayAll ? team : team.filter((one) => one.id === person.employee?.id)
    const people = shown.map(({ id, full_name, phone }) => ({ id, name: full_name, phone: !!phone, on: on.includes(id), mail: !mailOff.includes(id), push: !phoneOff.includes(id), device: devices.has(id) }))
    const seen = mayAll ? await readSeen() : {}
    const own = person.employee?.id || '', read = mayAll ? notices.map((one) => ({ ...one, seen: seen[one.id] || [] })) : notices.filter((one) => one.all || one.to?.includes(own)).map(({ id, at, by, text, all }) => ({ id, at, by, text, all }))
    return reply({ mayAll, maySend, superAdmin: person.roles && !person.employee, connected: isWhatsAppConfigured(), me: people.find((one) => one.id === person.employee?.id) || null, people: mayAll ? people : [], notices: read })
  } catch (error) { return broken('notifications not read', error) }
}

export async function POST(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person } = access
  const body = await request.json().catch(() => null)
  try {
    if (body?.action === 'switch') {
      if (!isId(body.id) || typeof body.on !== 'boolean' || !['mail', 'phone', 'whatsapp'].includes(body.way)) return fail('Invalid request.')
      if (!maySwitch(person)) return fail('Only a head or an admin can switch notifications on or off.', 403)
      const one = (await readTeam()).find((row) => row.id === body.id)
      if (!one) return fail('This person was not found. Refresh the page.', 404)
      if (body.way === 'whatsapp' && body.on && !one.phone) return fail('There is no mobile number for this person. The super admin can add it under Staff.', 409)
      await changeAlerts((settings) => {
        const list = body.way === 'mail' ? 'mailOff' : body.way === 'phone' ? 'phoneOff' : 'on'
        settings[list] = [...settings[list].filter((id) => id !== one.id), ...(body.on === (list === 'on') ? [one.id] : [])]
      })
      return reply({ success: true })
    }
    if (body?.action === 'seen') {
      const me = person.employee, ids: unknown[] = Array.isArray(body.ids) ? body.ids.slice(0, 30) : []
      if (!me) return reply({ success: true }) // an admin writes, and is not in the list
      await markSeen((await readAlerts()).notices.filter((one) => ids.includes(one.id) && (one.all || one.to?.includes(me.id))).map((one) => one.id), me)
      return reply({ success: true })
    }
    if (body?.action === 'send') {
      if (!mayNotify(person)) return fail('Only a head or the super admin can send a notification.', 403)
      const words = typeof body.text === 'string' ? body.text.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : ''
      if (!words) return fail('Please write a message.')
      if (words.length > MOST_LETTERS) return fail(`Please write at most ${MOST_LETTERS} letters.`)
      const ids: unknown[] = Array.isArray(body.to) ? body.to : []
      const [team, settings] = await Promise.all([readTeam(), readAlerts()]), all = body.all === true
      const people = team.filter((one) => (all || ids.includes(one.id)) && !isSilent(one.id, settings))
      if (!people.length) return fail('Please choose at least one person who has something switched on.')
      if (countLimits(`notify:${person.user.id}`, [[10, 3_600_000]])) return fail('You sent many notifications. Please wait an hour.', 429)
      return reply({ success: true, notice: await sendNotice(people, words, personName(person), all) }, 201)
    }
    return fail('Invalid request.')
  } catch (error) { return broken('notification not saved', error) }
}
