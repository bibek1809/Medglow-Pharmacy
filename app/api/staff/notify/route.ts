import { countLimits } from '@/lib/rate-limit'
import { allow, broken, fail, isId, personName, reply, type Person } from '@/lib/staff'
import { changeAlerts, openUntil, readAlerts, readTeam, sendNotice, startLink } from '@/lib/team-alerts'
import { isWhatsAppConfigured } from '@/lib/whatsapp'

export const dynamic = 'force-dynamic'

const MOST_LETTERS = 700
/** A head and the super admin. The admin login is open on the shop computer, so nobody would know who wrote. */
const mayNotify = (person: Person) => person.roles || person.employee?.level === 'head'

/** Who gets order alerts on WhatsApp. Everybody sees only their own; a head and the super admin see all. */
export async function GET(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person } = access
  try {
    const [team, { on, notices }] = await Promise.all([readTeam(), readAlerts()])
    const mayAll = mayNotify(person), shown = mayAll ? team : team.filter((one) => one.id === person.employee?.id)
    const open = await openUntil(shown.map(({ phone }) => phone))
    const people = shown.map(({ id, full_name, phone }) => ({ id, name: full_name, phone: !!phone, on: on.includes(id), until: open[phone] || null }))
    return reply({ mayAll, admin: person.admin, connected: isWhatsAppConfigured(), link: startLink(), me: people.find((one) => one.id === person.employee?.id) || null, people: mayAll ? people : [], notices: mayAll ? notices : [] })
  } catch (error) { return broken('notifications not read', error) }
}

export async function POST(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person } = access
  const body = await request.json().catch(() => null)
  try {
    if (body?.action === 'switch') {
      if (!isId(body.id) || typeof body.on !== 'boolean') return fail('Invalid request.')
      if (!mayNotify(person) && body.id !== person.employee?.id) return fail('You can change only your own alerts.', 403)
      const one = (await readTeam()).find((row) => row.id === body.id)
      if (!one) return fail('This person was not found. Refresh the page.', 404)
      if (body.on && !one.phone) return fail('There is no mobile number for this person. The super admin can add it under Staff.', 409)
      await changeAlerts((settings) => { settings.on = [...settings.on.filter((id) => id !== one.id), ...(body.on ? [one.id] : [])] })
      return reply({ success: true })
    }
    if (body?.action === 'send') {
      if (!mayNotify(person)) return fail('Only a head or the super admin can send a notification.', 403)
      const words = typeof body.text === 'string' ? body.text.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim() : ''
      if (!words) return fail('Please write a message.')
      if (words.length > MOST_LETTERS) return fail(`Please write at most ${MOST_LETTERS} letters.`)
      const ids: unknown[] = Array.isArray(body.to) ? body.to : []
      const people = (await readTeam()).filter((one) => ids.includes(one.id))
      if (!people.length) return fail('Please choose at least one person.')
      if (countLimits(`notify:${person.user.id}`, [[10, 3_600_000]])) return fail('You sent many notifications. Please wait an hour.', 429)
      return reply({ success: true, notice: await sendNotice(people, words, personName(person)) }, 201)
    }
    return fail('Invalid request.')
  } catch (error) { return broken('notification not saved', error) }
}
