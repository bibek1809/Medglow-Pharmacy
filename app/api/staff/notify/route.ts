import { countLimits } from '@/lib/rate-limit'
import { allow, broken, fail, isId, personName, reply, type Person } from '@/lib/staff'
import { peopleWithPhone } from '@/lib/push'
import { hasChat, readGroups } from '@/lib/team-chat'
import { changeAlerts, markSeen, readAlerts, readSeen, readTeam, sendNotice, tellGroup } from '@/lib/team-alerts'

export const dynamic = 'force-dynamic'

const MOST_LETTERS = 700
/** A head and the super admin. The admin login is open on the shop computer, so nobody would know who wrote. */
const mayNotify = (person: Person) => person.roles || person.employee?.level === 'head'

/** Who gets order alerts, and how, is switched by a head or an admin only. */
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
    const [team, { mailOff, phoneOff, group, notices }, devices] = await Promise.all([readTeam(), readAlerts(), peopleWithPhone()])
    const maySend = mayNotify(person), mayAll = maySwitch(person), shown = mayAll ? team : team.filter((one) => one.id === person.employee?.id)
    const people = shown.map(({ id, full_name }) => ({ id, name: full_name, mail: !mailOff.includes(id), push: !phoneOff.includes(id), device: devices.has(id) }))
    const seen = mayAll ? await readSeen() : {}
    const own = person.employee?.id || '', read = mayAll ? notices.map((one) => ({ ...one, seen: seen[one.id] || [] })) : notices.filter((one) => one.all || one.to?.includes(own)).map(({ id, at, by, text, all }) => ({ id, at, by, text, all }))
    return reply({ mayAll, maySend, superAdmin: person.roles && !person.employee, group: group && hasChat() ? { name: group.name, on: group.on } : null, hasChat: hasChat(), mayConnect: person.roles,  me: people.find((one) => one.id === person.employee?.id) || null, people: mayAll ? people : [], notices: read })
  } catch (error) { return broken('notifications not read', error) }
}

export async function POST(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person } = access
  const body = await request.json().catch(() => null)
  try {
    if (body?.action === 'switch') {
      if (!isId(body.id) || typeof body.on !== 'boolean' || !['mail', 'phone'].includes(body.way)) return fail('Invalid request.')
      if (!maySwitch(person)) return fail('Only a head or an admin can switch notifications on or off.', 403)
      const one = (await readTeam()).find((row) => row.id === body.id)
      if (!one) return fail('This person was not found. Refresh the page.', 404)
      await changeAlerts((settings) => {
        const list = body.way === 'mail' ? 'mailOff' : 'phoneOff'
        settings[list] = [...settings[list].filter((id) => id !== one.id), ...(body.on ? [] : [one.id])]
      })
      return reply({ success: true })
    }
    if (body?.action === 'group-switch') {
      if (typeof body.on !== 'boolean') return fail('Invalid request.')
      if (!maySwitch(person)) return fail('Only a head or an admin can switch the group on or off.', 403)
      await changeAlerts((settings) => { if (settings.group) settings.group.on = body.on })
      return reply({ success: true })
    }
    if (body?.action === 'group-test') {
      if (!maySwitch(person)) return fail('Only a head or an admin can do this.', 403)
      if (countLimits(`group:${person.user.id}`, [[10, 3_600_000]])) return fail('That was very often. Please try again in an hour.', 429)
      const sent = await tellGroup({ title: 'Test message', body: 'New orders and messages for the team come here.', url: '/staff/notifications', tag: `test-${Date.now()}` })
      return sent ? reply({ success: true }) : fail('Element did not take the message. Is the shop account still in the group, and the group switched on?', 502)
    }
    if (['group-list', 'group-connect', 'group-remove'].includes(body?.action)) {
      if (!person.roles) return fail('Only the super admin can connect a group.', 403)
      if (body.action === 'group-remove') { await changeAlerts((settings) => { settings.group = null }); return reply({ success: true }) }
      if (!hasChat()) return fail('The Element account is missing in Vercel.', 409)
      const groups = await readGroups()
      if (!groups) return fail('The login to Element did not work. Please check the name and the password in Vercel.', 502)
      if (body.action === 'group-list') return reply({ groups })
      const group = groups.find(({ id }) => id === body.id)
      if (!group) return fail('This group was not found. Please look for the groups again.', 404)
      if (group.locked) return fail('Encryption is on in this group, so the website cannot write there. Make a new group with encryption off.', 409)
      await changeAlerts((settings) => { settings.group = { id: group.id, name: group.name, on: true } })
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
      const team = await readTeam(), all = body.all === true
      const people = team.filter((one) => all || ids.includes(one.id))
      if (!people.length) return fail('Please choose at least one person.')
      if (countLimits(`notify:${person.user.id}`, [[10, 3_600_000]])) return fail('You sent many notifications. Please wait an hour.', 429)
      return reply({ success: true, notice: await sendNotice(people, words, personName(person), all) }, 201)
    }
    return fail('Invalid request.')
  } catch (error) { return broken('notification not saved', error) }
}
