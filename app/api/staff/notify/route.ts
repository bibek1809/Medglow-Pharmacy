import { countLimits } from '@/lib/rate-limit'
import { allow, broken, fail, isId, personName, reply, type Person } from '@/lib/staff'
import { changeAlerts, openUntil, readAlerts, readTeam, sendNotice, startLink } from '@/lib/team-alerts'
import { isWhatsAppConfigured } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

const MOST_LETTERS = 700
/** A head and the super admin. The admin login is open on the shop computer, so nobody would know who wrote. */
const mayNotify = (person: Person) => person.roles || person.employee?.level === 'head'

/** Who gets alerts on WhatsApp is switched by a head or an admin only. */
const maySwitch = (person: Person) => person.admin || mayNotify(person)

/** Who gets order alerts on WhatsApp. Everybody sees only their own; a head and the admins see all. */
export async function GET(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person } = access
  try {
    const [team, { on, mailOff, notices }] = await Promise.all([readTeam(), readAlerts()])
    const maySend = mayNotify(person), mayAll = maySwitch(person), shown = mayAll ? team : team.filter((one) => one.id === person.employee?.id)
    const open = await openUntil(shown.map(({ phone }) => phone))
    const people = shown.map(({ id, full_name, phone }) => ({ id, name: full_name, phone: !!phone, on: on.includes(id), mail: !mailOff.includes(id), until: open[phone] || null }))
    return reply({ mayAll, maySend, connected: isWhatsAppConfigured(), link: startLink(), me: people.find((one) => one.id === person.employee?.id) || null, people: mayAll ? people : [], notices: mayAll ? notices : [] })
  } catch (error) { return broken('notifications not read', error) }
}

export async function POST(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person } = access
  const body = await request.json().catch(() => null)
  try {
    if (body?.action === 'switch') {
      if (!isId(body.id) || typeof body.on !== 'boolean' || !['mail', 'whatsapp'].includes(body.way)) return fail('Invalid request.')
      if (!maySwitch(person)) return fail('Only a head or an admin can switch notifications on or off.', 403)
      const one = (await readTeam()).find((row) => row.id === body.id)
      if (!one) return fail('This person was not found. Refresh the page.', 404)
      if (body.way === 'whatsapp' && body.on && !one.phone) return fail('There is no mobile number for this person. The super admin can add it under Staff.', 409)
      await changeAlerts((settings) => {
        const list = body.way === 'mail' ? 'mailOff' : 'on'
        settings[list] = [...settings[list].filter((id) => id !== one.id), ...(body.on === (list === 'on') ? [one.id] : [])]
      })
      return reply({ success: true })
    }
    if (body?.action === 'send') {
      if (!mayNotify(person)) return fail('Only a head or the super admin can send a notification.', 403)
      const words = typeof body.text === 'string' ? body.text.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : ''
      if (!words) return fail('Please write a message.')
      if (words.length > MOST_LETTERS) return fail(`Please write at most ${MOST_LETTERS} letters.`)
      const ids: unknown[] = Array.isArray(body.to) ? body.to : []
      const [team, { on, mailOff }] = await Promise.all([readTeam(), readAlerts()])
      const people = team.filter((one) => ids.includes(one.id) && (on.includes(one.id) || !mailOff.includes(one.id)))
      if (!people.length) return fail('Please choose at least one person who has email or WhatsApp switched on.')
      if (countLimits(`notify:${person.user.id}`, [[10, 3_600_000]])) return fail('You sent many notifications. Please wait an hour.', 429)
      return reply({ success: true, notice: await sendNotice(people, words, personName(person)) }, 201)
    }
    return fail('Invalid request.')
  } catch (error) { return broken('notification not saved', error) }
}
