import { addDays, isHours, isWorkShift, NEEDED, showDay, SHIFTS, shiftWords, weekDays, type Employee, type Leave, type Plan, type Shift, type Wish, type WorkShift } from '@/lib/staff-types'

// Makes the schedule of one week. Used in the browser for the first idea and on the server when nobody made one.
//   1. Everybody with a weekly day off gets exactly one, the head too when there are two other employees. Wishes come first, the earliest wish before later ones.
//      Without a wish the head gets Saturday or Sunday, and everybody else another day.
//   2. As few people as possible are off on the same day.
//   3. Morning and evening have somebody on every day when at least two people work. Then wishes, then an even share. Who is more than needed can have the day shift.
//      In turns: before the day off a morning shift, after it an evening shift. So one day off is about 45 free hours.
//   4. Somebody on probation always has a colleague in the shift who is not on probation, even if the other shift stays empty then.
//   5. Nobody gets two free days in a row: a day off never comes right beside the day off of the week before or after, approved leave or a
//      public holiday. Only an empty shift would be worse. Somebody who wishes for it gets it when nobody else wants that day off.
//   6. An admin can say that somebody has no day off this week (noOff). That day is saved for them (settleDays in lib/staff.ts).
// Part-time people have their own hours (partHours) and are not in here.
// What nobody wished for is random.

type Member = Pick<Employee, 'id' | 'level' | 'weekly_off' | 'weekly_rest' | 'joined_on' | 'on_probation'>

/** A head has a day off only when at least this many other employees, not counting probation, can keep the shop open. */
export const HEAD_OFF_FROM = 2
const enoughForHead = (team: Pick<Member, 'level' | 'on_probation'>[]) => team.filter((other) => other.level !== 'head' && !other.on_probation).length >= HEAD_OFF_FROM
/** The super admin can choose for each person that they need no weekly day off (weekly_rest). */
export const hasDayOff = (member: Pick<Member, 'level' | 'weekly_off' | 'weekly_rest'>, team: Pick<Member, 'level' | 'on_probation'>[]) => member.weekly_rest !== false && (member.level === 'head' ? enoughForHead(team) : member.weekly_off !== null)
/** In a small team, where the head can have no weekly day off, the head is at the shop from 7 am to 8 pm. Then no shift is empty and nobody is alone. */
export const coveringHead = <T extends Pick<Member, 'level' | 'on_probation'>>(team: T[]) => enoughForHead(team) ? undefined : team.find((member) => member.level === 'head')
type Away = Pick<Leave, 'employee_id' | 'start_date' | 'end_date' | 'half' | 'status'>

/** What is right before and after the week: who is off on the Saturday before, who is off on the Sunday after, and the public holidays. */
export type Near = { before: string[]; after: string[]; holidays: string[] }
export const NOTHING_NEAR: Near = { before: [], after: [], holidays: [] }
/** True when this day off would make two free days in a row. */
export function besideFreeDay(week: string, id: string, index: number, near: Near, leaves: Away[]) {
  if ((index === 0 && near.before.includes(id)) || (index === 6 && near.after.includes(id))) return true
  return [-1, 1].map((step) => addDays(week, index + step)).some((day) => near.holidays.includes(day) || leaves.some((leave) => leave.employee_id === id && leave.status === 'approved' && !leave.half && leave.start_date <= day && leave.end_date >= day))
}
/** Counts more than a wish or the weekend, and less than an empty shift. */
const IN_A_ROW = 8

export function makePlan({ week, team, wishes, leaves, near = NOTHING_NEAR, noOff = [], random = Math.random }: { week: string; team: Member[]; wishes: Wish[]; leaves: Away[]; near?: Near; noOff?: string[]; random?: () => number }): Plan {
  const days = weekDays(week)
  const plan: Plan = Object.fromEntries(team.map((member) => [member.id, days.map(() => 'off' as Shift)]))
  const wishOf = new Map(wishes.map((wish) => [wish.employee_id, wish]))
  const onLeave = (id: string, day: string) => leaves.some((leave) => leave.employee_id === id && leave.status === 'approved' && !leave.half && leave.start_date <= day && leave.end_date >= day)
  const shuffled = team.map((member) => ({ member, order: random() })).sort((a, b) => a.order - b.order).map(({ member }) => member)
  const byWish = [...shuffled].sort((a, b) => (wishOf.get(a.id)?.created_at || '9').localeCompare(wishOf.get(b.id)?.created_at || '9'))

  // Days off
  const offs = days.map(() => 0), dayOff = new Map<string, number>()
  // The head is first, because only two days are right for the head.
  const needs = byWish.filter((member) => hasDayOff(member, team) && !noOff.includes(member.id)).sort((a, b) => Number(b.level === 'head') - Number(a.level === 'head'))
  const mostTogether = Math.ceil(needs.length / 7) || 1
  const take = (id: string, index: number) => { dayOff.set(id, index); offs[index] += 1 }
  // Two people who are not on probation are needed for the two shifts. High when this person's day off would leave fewer.
  const tooFew = (member: Member, index: number) => {
    const left = team.filter((other) => other.id !== member.id && other.joined_on <= days[index] && dayOff.get(other.id) !== index && !onLeave(other.id, days[index]))
    return (left.length < 2 ? 10 : 0) + (left.filter((other) => !other.on_probation).length < 2 ? 10 : 0)
  }
  const wishesFor = (index: number) => wishes.filter((wish) => wish.day_off === index).length
  for (const member of needs) {
    const wanted = wishOf.get(member.id)?.day_off ?? null
    if (wanted !== null && (wishesFor(wanted) < 2 || !besideFreeDay(week, member.id, wanted, near, leaves)) && offs[wanted] < mostTogether && days.every((_, index) => tooFew(member, wanted) <= tooFew(member, index))) take(member.id, wanted)
    else if (member.level === 'head') choose(member)
  }
  for (const member of needs) if (!dayOff.has(member.id)) choose(member)
  function choose(member: Member) {
    // During approved leave the usual day off stays, because the leave was counted with it.
    if (member.weekly_off !== null && onLeave(member.id, days[member.weekly_off])) return take(member.id, member.weekly_off)
    const missing = (index: number) => offs[index] + team.filter((other) => onLeave(other.id, days[index])).length + (onLeave(member.id, days[index]) ? 100 : 0)
    const weekend = (index: number) => index === 0 || index === 6
    // The head takes the weekend day that nobody wished for.
    const right = (index: number) => member.level === 'head' ? (weekend(index) ? 0 : 3) + wishesFor(index) * 0.6 : weekend(index) ? 0.65 : 0
    const best = days.map((_, index) => ({ index, score: missing(index) + tooFew(member, index) + right(index) + (besideFreeDay(week, member.id, index, near, leaves) ? IN_A_ROW : 0) + random() * 0.3 })).sort((a, b) => a.score - b.score)[0]
    take(member.id, best.index)
  }

  // Shifts
  const count = new Map(team.map((member) => [member.id, { morning: 0, day: 0, evening: 0 }]))
  days.forEach((day, index) => {
    const working = byWish.filter((member) => member.joined_on <= day && dayOff.get(member.id) !== index)
    const here = working.filter((member) => !onLeave(member.id, day))
    const groups: Record<WorkShift, Member[]> = { morning: [], day: [], evening: [] }
    const wishFor = (member: Member): WorkShift | null => { const letter = wishOf.get(member.id)?.shifts[index]; return letter === 'M' ? 'morning' : letter === 'D' ? 'day' : letter === 'E' ? 'evening' : null }
    // Morning on the way to the day off and evening after it. Right beside the day off it counts more than an even share.
    const turn = (member: Member, shift: WorkShift) => {
      const off = dayOff.get(member.id)
      if (off === undefined || shift === (index < off ? 'morning' : 'evening')) return 0
      return (Math.abs(index - off) === 1 ? 12 : 2) * (shift === 'day' ? 0.5 : 1)
    }
    const join = (member: Member, open: WorkShift[]) => {
      const own = count.get(member.id)!
      groups[open.map((shift) => ({ shift, score: groups[shift].length * 10 + own[shift] + turn(member, shift) + random() * 0.5 })).sort((a, b) => a.score - b.score)[0].shift].push(member)
    }
    const skilled = here.filter((member) => !member.on_probation), both: WorkShift[] = [...NEEDED], all = Object.keys(SHIFTS) as WorkShift[]
    for (const member of skilled) { const wish = wishFor(member); if (wish) groups[wish].push(member) }
    // Whoever has the day off tomorrow or had it yesterday chooses first, so that the long free time works out.
    const beside = (member: Member) => Number(Math.abs(index - (dayOff.get(member.id) ?? -9)) === 1)
    for (const member of skilled.filter((item) => !wishFor(item)).sort(() => random() - 0.5).sort((a, b) => beside(b) - beside(a))) join(member, both.every((shift) => groups[shift].length) ? all : both)
    // Everybody wished for the same shift: the latest wish moves. The day shift gives somebody first, because it may stay empty.
    if (skilled.length > 1) for (const [empty, other] of [['morning', 'evening'], ['evening', 'morning']] as const) if (!groups[empty].length) groups[empty].push((groups.day.length ? groups.day : groups[other]).pop()!)
    // Then the people on probation: only where somebody else already is. In the day shift the others are there before 3 pm and after 12 pm.
    for (const member of here.filter((item) => item.on_probation)) {
      const staffed = both.filter((shift) => groups[shift].some((other) => !other.on_probation)), taken = staffed.length === 2 ? all : staffed, wish = wishFor(member)
      join(member, wish && (!taken.length || taken.includes(wish)) ? [wish] : taken.length ? taken : both)
    }
    for (const shift of Object.keys(SHIFTS) as WorkShift[]) for (const member of groups[shift]) { plan[member.id][index] = shift; count.get(member.id)![shift] += 1 }
    // Somebody on leave keeps a working day in the plan, so that the day counts as leave and not as a day off.
    for (const member of working) if (!here.includes(member)) plan[member.id][index] = 'morning'
  })
  return plan
}

/**
 * Somebody new comes after the schedule was made. Gives only their own row, nobody else's days change.
 * They fill empty shifts first, then the shift with fewer people. Somebody on probation joins a colleague who is not on probation.
 * Days before they start stay free. Whoever works the whole week gets one day off, on a day when they are needed least.
 */
export function joinPlan({ week, today, plan, team, leaves, member, near = NOTHING_NEAR, random = Math.random }: { week: string; today: string; plan: Plan; team: Member[]; leaves: Away[]; member: Member; near?: Near; random?: () => number }): Shift[] {
  const days = weekDays(week), from = member.joined_on > today ? member.joined_on : today
  const onLeave = (id: string, day: string) => leaves.some((leave) => leave.employee_id === id && leave.status === 'approved' && !leave.half && leave.start_date <= day && leave.end_date >= day)
  const both: WorkShift[] = [...NEEDED]
  const here = (index: number, shift: WorkShift) => team.filter((other) => other.id !== member.id && other.joined_on <= days[index] && plan[other.id]?.[index] === shift && !onLeave(other.id, days[index]))
  const skilled = (index: number, shift: WorkShift) => here(index, shift).some((other) => !other.on_probation)
  let off = -1
  if (from <= week && hasDayOff(member, team)) {
    // High when they are needed that day. Somebody on probation is needed nowhere, and is best off when nobody could be with them.
    const needed = (index: number) => member.on_probation ? (both.some((shift) => skilled(index, shift)) ? 10 : 0) : both.filter((shift) => !skilled(index, shift)).length * 10
    const right = (index: number) => ((index === 0 || index === 6) === (member.level === 'head') ? 0 : 3)
    off = days.map((day, index) => ({ index, score: needed(index) + right(index) + (besideFreeDay(week, member.id, index, near, leaves) ? IN_A_ROW : 0) - here(index, 'morning').length - here(index, 'evening').length + (onLeave(member.id, day) ? 100 : 0) + random() * 0.5 })).sort((a, b) => a.score - b.score)[0].index
  }
  const count = { morning: 0, day: 0, evening: 0 }
  return days.map((day, index) => {
    if (day < from || index === off) return 'off'
    const staffed = both.filter((shift) => skilled(index, shift)), can = staffed.length === 2 ? Object.keys(SHIFTS) as WorkShift[] : member.on_probation ? staffed : both
    const score = (shift: WorkShift) => (member.on_probation || shift === 'day' || skilled(index, shift) ? 0 : -100) + here(index, shift).length * 10 + count[shift] + random() * 0.5
    const best = (can.length ? can : both).map((shift) => ({ shift, score: score(shift) })).sort((a, b) => a.score - b.score)[0].shift
    count[best] += 1
    return best
  })
}

export type ShiftChange = { id: string; day: string; from: Shift; to: Shift }
export type Gap = { day: string; shift: WorkShift }

/**
 * Leave was approved after the schedule was made. Fills only the shifts that the person on leave leaves empty:
 * first somebody from the day shift or the fuller shift moves, then somebody swaps their day off with another day of the same week.
 * A shift with only people on probation counts as empty. If nobody can join them, they go to the other shift.
 * Days up to and including "today" stay, because people are already at work. All other days stay as they are.
 */
export function coverLeave({ week, today, plan: old, team, wishes, leaves, leave, near = NOTHING_NEAR, random = Math.random }: { week: string; today: string; plan: Plan; team: Member[]; wishes: Wish[]; leaves: Away[]; leave: Away; near?: Near; random?: () => number }): { plan: Plan; changes: ShiftChange[]; gaps: Gap[] } {
  const days = weekDays(week)
  const plan: Plan = Object.fromEntries(Object.entries(old).map(([id, row]) => [id, [...row]]))
  const members = team.filter((member) => plan[member.id])
  const wishOf = new Map(wishes.map((wish) => [wish.employee_id, wish]))
  const away = (id: string, day: string) => [...leaves, leave].some((item) => item.employee_id === id && item.status === 'approved' && !item.half && item.start_date <= day && item.end_date >= day)
  const free = (member: Member, index: number) => member.joined_on <= days[index] && !away(member.id, days[index])
  const on = (index: number, shift: Shift) => members.filter((member) => free(member, index) && plan[member.id][index] === shift)
  // The other days of the person on leave stay as they are.
  const canChange = (member: Member) => member.id !== leave.employee_id
  const otherOf = (shift: WorkShift): WorkShift => (shift === 'morning' ? 'evening' : 'morning')
  const isFine = (people: Member[]) => people.some((member) => !member.on_probation)
  // People who can leave this shift: they are not on probation, and what stays behind is still fine.
  const canLeave = (index: number, shift: WorkShift) => { const people = on(index, shift); return people.filter((member) => canChange(member) && !member.on_probation && (shift === 'day' || isFine(people.filter((other) => other !== member)))) }
  // Who is asked first: nobody loses a wish if somebody else can do it, and the head comes last.
  const cost = (member: Member, index: number, loses: 'M' | 'D' | 'E' | 'off') => {
    const wish = wishOf.get(member.id)
    return (loses === 'off' ? wish?.day_off === index : wish?.shifts[index] === loses) ? 10 : member.level === 'head' ? 2 : 0
  }
  const move = (index: number, shift: WorkShift) => {
    const best = (['day', otherOf(shift)] as WorkShift[]).flatMap((from, order) => canLeave(index, from).map((member) => ({ member, score: cost(member, index, SHIFTS[from].letter) + order * 1.5 + random() }))).sort((a, b) => a.score - b.score)[0]
    if (!best) return false
    plan[best.member.id][index] = shift
    return true
  }
  const swap = (index: number, shift: WorkShift) => {
    const options = on(index, 'off').filter((member) => canChange(member) && !member.on_probation).flatMap((member) => days.flatMap((day, other) => {
      const works = plan[member.id][other]
      if (day <= today || other === index || !isWorkShift(works) || !free(member, other)) return []
      const left = on(other, works).filter((item) => item !== member), same = works === 'day' ? left.length + 1 : isFine(left) ? left.length : 0, rest = on(other, otherOf(works)).length
      if (!same && !canLeave(other, otherOf(works)).length && !canLeave(other, 'day').length) return [] // that day would get an empty shift instead
      return [{ member, other, works, same, score: cost(member, index, 'off') + (same ? 0 : 5) + (besideFreeDay(week, member.id, other, near, leaves) ? 20 : 0) - (same + rest) * 0.1 + random() * 0.05 }]
    })).sort((a, b) => a.score - b.score)
    const best = options[0]
    if (!best) return false
    plan[best.member.id][index] = shift
    plan[best.member.id][best.other] = 'off'
    if (!best.same) move(best.other, best.works)
    return true
  }
  const gaps: Gap[] = [], allDay = coveringHead(members)
  days.forEach((day, index) => {
    const shift = old[leave.employee_id]?.[index]
    if (allDay && canChange(allDay) && free(allDay, index) && plan[allDay.id][index] !== 'off') return
    // Nobody has to take over a day shift or the hours of somebody part-time.
    if (leave.half || leave.status !== 'approved' || day < today || day < leave.start_date || day > leave.end_date || !shift || !isWorkShift(shift) || shift === 'day' || isFine(on(index, shift))) return
    if (day > today && (move(index, shift) || swap(index, shift))) return
    gaps.push({ day, shift })
    if (day > today && isFine(on(index, otherOf(shift)))) for (const member of on(index, shift)) plan[member.id][index] = otherOf(shift)
  })
  const changes = members.flatMap((member) => days.flatMap((day, index): ShiftChange[] => (plan[member.id][index] === old[member.id][index] ? [] : [{ id: member.id, day, from: old[member.id][index], to: plan[member.id][index] }])))
  return { plan, changes, gaps }
}

type Check = { week: string; plan: Plan; team: (Member & { name: string })[]; leaves: Away[] }
export type Clash = { key: string; ids: string[]; text: string }
/** Wishes that cannot all come true: too many people want the same day off, or everybody who works that day wants the same shift. */
export function wishClashes(team: (Member & { name: string })[], wishes: Pick<Wish, 'employee_id' | 'week_start' | 'day_off' | 'shifts'>[]): Clash[] {
  const wishOf = new Map(wishes.map((wish) => [wish.employee_id, wish]))
  const head = coveringHead(team)
  const perDay = Math.ceil(team.filter((member) => hasDayOff(member, team)).length / 7) || 1
  const list = (people: { name: string }[]) => people.map((member) => member.name).join(' and ')
  return weekDays(wishes[0]?.week_start || '2027-01-03').flatMap((day, index) => {
    const off = team.filter((member) => wishOf.get(member.id)?.day_off === index && hasDayOff(member, team))
    const working = team.filter((member) => member.joined_on <= day && !off.includes(member)), clashes: Clash[] = []
    const allDay = working.some((member) => member === head)
    if (off.length > perDay) clashes.push({ key: `${index} off`, ids: off.map((member) => member.id), text: `${showDay(day)}: ${list(off)} want the day off.` })
    const letters = working.map((member) => wishOf.get(member.id)?.shifts[index] || 'A')
    const wanted = Object.values(SHIFTS).filter(({ letter }) => letters.includes(letter)).map(({ name }) => name.toLowerCase()).join(' or ')
    for (const { letter, name } of NEEDED.map((shift) => SHIFTS[shift])) if (!allDay && working.length > 1 && letters.every((one) => one !== 'A' && one !== letter)) clashes.push({ key: `${index} ${letter}`, ids: working.map((member) => member.id), text: `${showDay(day)}: ${list(working)} want the ${wanted} shift, so nobody has the ${name.toLowerCase()} shift.` })
    return clashes
  })
}

/** Morning and evening shifts without anybody, or where somebody on probation is alone. The day shift can be empty. */
export function shiftProblems({ week, plan, team, leaves }: Check) {
  const problems: string[] = []
  const head = coveringHead(team)
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  weekDays(week).forEach((day, index) => {
    const here = team.filter((member) => member.joined_on <= day && !leaves.some((leave) => leave.employee_id === member.id && leave.status === 'approved' && !leave.half && leave.start_date <= day && leave.end_date >= day))
    if (here.some((member) => member === head && plan[member.id]?.[index] && plan[member.id][index] !== 'off')) return
    for (const shift of NEEDED) {
      const { name } = SHIFTS[shift]
      const people = here.filter((member) => plan[member.id]?.[index] === shift)
      if (here.length && !people.length) problems.push(`${names[index]}: nobody has the ${name.toLowerCase()} shift.`)
      else if (people.length && people.every((member) => member.on_probation)) problems.push(`${names[index]}: ${people.map((member) => member.name).join(' and ')} ${people.length > 1 ? 'are' : 'is'} on probation and ${people.length > 1 ? 'have' : 'has'} nobody else in the ${name.toLowerCase()} shift.`)
    }
  })
  return problems
}

/** What a person who makes the schedule should look at again. */
/** allowNoOff: an admin makes the schedule, so a week without a day off is on purpose. */
export function planProblems({ week, plan, team, leaves, near = NOTHING_NEAR, wishes = [], allowNoOff = false }: Check & { near?: Near; allowNoOff?: boolean; wishes?: Pick<Wish, 'employee_id' | 'day_off'>[] }) {
  const problems = shiftProblems({ week, plan, team, leaves })
  for (const member of team) {
    const from = member.joined_on > week ? weekDays(week).filter((day) => day < member.joined_on).length : 0
    const off = (plan[member.id] || []).slice(from).filter((shift) => shift === 'off').length
    const may = hasDayOff(member, team)
    if (!may && off) problems.push(member.level === 'head' && member.weekly_rest !== false ? `${member.name} is the head and can have a day off only with ${HEAD_OFF_FROM} other employees who are not on probation.` : `${member.name} has no weekly day off, but ${off} in this schedule.`)
    if (may && !from && off !== 1 && !(allowNoOff && !off)) problems.push(`${member.name} has ${off} days off instead of 1.`)
    for (const [index, list, other] of [[0, near.before, -1], [6, near.after, 7]] as const) {
      if (may && !from && plan[member.id]?.[index] === 'off' && list.includes(member.id) && !wishes.some((wish) => wish.employee_id === member.id && wish.day_off === index)) problems.push(`${member.name} has two days off in a row: ${[index, other].sort((a, b) => a - b).map((at) => showDay(addDays(week, at))).join(' and ')}.`)
    }
  }
  return problems
}

/** Full-time people have shifts, part-time people their own hours. Both can be free. */
export const isPlanFor = (plan: unknown, ids: string[], part: string[] = []): plan is Plan => !!plan && typeof plan === 'object' && !Array.isArray(plan) && [...ids, ...part].every((id) => {
  const row = (plan as Plan)[id]
  return Array.isArray(row) && row.length === 7 && row.every((shift) => shift === 'off' || (part.includes(id) ? isHours(shift) : isWorkShift(shift)))
})
export const weekEnd = (week: string) => addDays(week, 6)

type DayOf = { plan: Plan; leaves: Pick<Leave, 'employee_id' | 'start_date' | 'end_date' | 'half' | 'status'>[]; allDay?: string }
/** The week of one person in a few short lines, for example "Morning, 7 am to 3 pm: Sun 10, Mon 11". */
export function daysInWords(member: { id: string; joined_on: string }, week: string, { plan, leaves, allDay }: DayOf) {
  const lines = new Map<string, string[]>()
  weekDays(week).forEach((day, index) => {
    const shift = plan[member.id]?.[index], leave = leaves.find((item) => item.employee_id === member.id && item.status === 'approved' && item.start_date <= day && item.end_date >= day)
    if (day < member.joined_on) return
    const words = !shift || shift === 'off' ? 'Day off' : leave && !leave.half ? 'Leave' : member.id === allDay ? 'At the shop, 7 am to 8 pm' : shiftWords(shift)
    lines.set(words, [...(lines.get(words) || []), `${showDay(day).slice(0, 3)} ${Number(day.slice(8))}${leave?.half && shift !== 'off' ? ' (half leave)' : ''}`])
  })
  return [...lines].map(([words, days]) => `${words}: ${days.join(', ')}`)
}
