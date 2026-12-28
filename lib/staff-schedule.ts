import { addDays, SHIFTS, weekDays, type Employee, type Leave, type Plan, type Shift, type Wish, type WorkShift } from '@/lib/staff-types'

// Makes the schedule of one week. Used in the browser for the first idea and on the server when nobody made one.
//   1. Everybody with a weekly day off gets exactly one, the head too when there are three other employees. Wishes come first, the earliest wish before later ones.
//   2. As few people as possible are off on the same day.
//   3. Both shifts have somebody on every day when at least two people work. Then wishes, then an even share.
// What nobody wished for is random.

type Member = Pick<Employee, 'id' | 'level' | 'weekly_off' | 'joined_on'>

/** A head has a day off only when at least this many other employees can keep the shop open. */
export const HEAD_OFF_FROM = 3
export const hasDayOff = (member: Pick<Member, 'level' | 'weekly_off'>, team: Pick<Member, 'level'>[]) => member.level === 'head' ? team.filter((other) => other.level !== 'head').length >= HEAD_OFF_FROM : member.weekly_off !== null
type Away = Pick<Leave, 'employee_id' | 'start_date' | 'end_date' | 'half' | 'status'>

export function makePlan({ week, team, wishes, leaves, random = Math.random }: { week: string; team: Member[]; wishes: Wish[]; leaves: Away[]; random?: () => number }): Plan {
  const days = weekDays(week)
  const plan: Plan = Object.fromEntries(team.map((member) => [member.id, days.map(() => 'off' as Shift)]))
  const wishOf = new Map(wishes.map((wish) => [wish.employee_id, wish]))
  const onLeave = (id: string, day: string) => leaves.some((leave) => leave.employee_id === id && leave.status === 'approved' && !leave.half && leave.start_date <= day && leave.end_date >= day)
  const shuffled = team.map((member) => ({ member, order: random() })).sort((a, b) => a.order - b.order).map(({ member }) => member)
  const byWish = [...shuffled].sort((a, b) => (wishOf.get(a.id)?.created_at || '9').localeCompare(wishOf.get(b.id)?.created_at || '9'))

  // Days off
  const offs = days.map(() => 0), dayOff = new Map<string, number>()
  const needs = byWish.filter((member) => hasDayOff(member, team))
  const mostTogether = Math.ceil(needs.length / 7) || 1
  const take = (id: string, index: number) => { dayOff.set(id, index); offs[index] += 1 }
  for (const member of needs) {
    const wanted = wishOf.get(member.id)?.day_off ?? null
    if (wanted !== null && offs[wanted] < mostTogether) take(member.id, wanted)
  }
  for (const member of needs) {
    if (dayOff.has(member.id)) continue
    // During approved leave the usual day off stays, because the leave was counted with it.
    if (member.weekly_off !== null && onLeave(member.id, days[member.weekly_off])) { take(member.id, member.weekly_off); continue }
    const missing = (index: number) => offs[index] + team.filter((other) => onLeave(other.id, days[index])).length + (onLeave(member.id, days[index]) ? 100 : 0)
    const best = days.map((_, index) => ({ index, score: missing(index) + random() * 0.5 })).sort((a, b) => a.score - b.score)[0]
    take(member.id, best.index)
  }

  // Shifts
  const count = new Map(team.map((member) => [member.id, { morning: 0, evening: 0 }]))
  days.forEach((day, index) => {
    const working = byWish.filter((member) => member.joined_on <= day && dayOff.get(member.id) !== index)
    const here = working.filter((member) => !onLeave(member.id, day))
    const groups: Record<WorkShift, Member[]> = { morning: [], evening: [] }
    const wishFor = (member: Member): WorkShift | null => { const letter = wishOf.get(member.id)?.shifts[index]; return letter === 'M' ? 'morning' : letter === 'E' ? 'evening' : null }
    for (const member of here) { const wish = wishFor(member); if (wish) groups[wish].push(member) }
    for (const member of here.filter((item) => !wishFor(item)).sort(() => random() - 0.5)) {
      const own = count.get(member.id)!
      const score = (shift: WorkShift) => groups[shift].length * 10 + own[shift] + random() * 0.5
      groups[score('morning') <= score('evening') ? 'morning' : 'evening'].push(member)
    }
    // Everybody wished for the same shift: the latest wish moves.
    if (here.length > 1) for (const [empty, full] of [['morning', 'evening'], ['evening', 'morning']] as const) if (!groups[empty].length) groups[empty].push(groups[full].pop()!)
    for (const shift of Object.keys(SHIFTS) as WorkShift[]) for (const member of groups[shift]) { plan[member.id][index] = shift; count.get(member.id)![shift] += 1 }
    // Somebody on leave keeps a working day in the plan, so that the day counts as leave and not as a day off.
    for (const member of working) if (!here.includes(member)) plan[member.id][index] = 'morning'
  })
  return plan
}

/** What a person who makes the schedule should look at again. */
export function planProblems({ week, plan, team, leaves }: { week: string; plan: Plan; team: (Member & { name: string })[]; leaves: Away[] }) {
  const problems: string[] = []
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  weekDays(week).forEach((day, index) => {
    const here = team.filter((member) => member.joined_on <= day && !leaves.some((leave) => leave.employee_id === member.id && leave.status === 'approved' && !leave.half && leave.start_date <= day && leave.end_date >= day))
    for (const [shift, { name }] of Object.entries(SHIFTS)) if (here.length && !here.some((member) => plan[member.id]?.[index] === shift)) problems.push(`${names[index]}: nobody has the ${name.toLowerCase()} shift.`)
  })
  for (const member of team) {
    const from = member.joined_on > week ? weekDays(week).filter((day) => day < member.joined_on).length : 0
    const off = (plan[member.id] || []).slice(from).filter((shift) => shift === 'off').length
    const may = hasDayOff(member, team)
    if (!may && off) problems.push(member.level === 'head' ? `${member.name} is the head and can have a day off only with ${HEAD_OFF_FROM} other employees.` : `${member.name} has no weekly day off, but ${off} in this schedule.`)
    if (may && !from && off !== 1) problems.push(`${member.name} has ${off} days off instead of 1.`)
  }
  return problems
}

export const isPlanFor = (plan: unknown, ids: string[]): plan is Plan => !!plan && typeof plan === 'object' && !Array.isArray(plan) && ids.every((id) => {
  const row = (plan as Plan)[id]
  return Array.isArray(row) && row.length === 7 && row.every((shift) => shift === 'off' || Object.hasOwn(SHIFTS, String(shift)))
})
export const weekEnd = (week: string) => addDays(week, 6)
