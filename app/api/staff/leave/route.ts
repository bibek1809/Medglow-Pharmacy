import { text } from '@/lib/form-input'
import { allow, broken, coverApprovedLeave, fail, isId, mailLeaveDecision, mailLeaveRequest, mayDecide, ONLY_SUPER, personName, readCollected, readHolidays, readLeave, readSchedules, reply, useCollected } from '@/lib/staff'
import { staffMonths } from '@/lib/staff-months'
import { addDays, HALVES, isDay, leaveDays, nepalDay, shiftFinder, showDays, type Employee, type Half, type Leave } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

const OPEN = ['waiting', 'approved']

export async function POST(request: Request) {
  const access = await allow(request, 'employee')
  if (!access.ok) return access.response
  const { person, db } = access
  const me = person.employee!
  const body = await request.json().catch(() => null)
  const half = (body?.half || '') as Half, start = body?.start, end = half ? start : body?.end, reason = text(body?.reason, 500)
  if (!Object.hasOwn(HALVES, String(half))) return fail('कृपया पूरा वा आधा दिन छान्नुहोस्।')
  if (!isDay(start) || !isDay(end)) return fail('कृपया दिन छान्नुहोस्।')
  if (end < start) return fail('अन्तिम दिन पहिलो दिनभन्दा अगाडि छ।')
  const today = nepalDay()
  if (start < addDays(today, -30)) return fail('यो ३० दिनभन्दा पुरानो हो। कृपया एडमिनसँग कुरा गर्नुहोस्।')
  if (end > staffMonths(today).end) return fail('अर्को महिनाको अन्त्यसम्मको मात्र छुट्टी माग्न मिल्छ।')
  if (start < me.joined_on) return fail('यो तपाईंको कामको पहिलो दिनभन्दा अगाडि हो।')
  if (reason.length < 3) return fail('कृपया कारण छोटकरीमा लेख्नुहोस्।')
  try {
    const [holidays, schedules, leaves] = await Promise.all([readHolidays(db, start, end), readSchedules(db, start, end), readLeave(db, start, end, me.id)])
    const shiftOf = shiftFinder(me, schedules)
    const days = leaveDays(start, end, half, (day) => shiftOf(day) === 'off', new Set(holidays.map((holiday) => holiday.day)))
    if (!days) return fail('यी दिन पहिल्यै बिदा हुन्: तपाईंको साप्ताहिक बिदा वा सार्वजनिक बिदा।')
    if (days > 120) return fail('यो धेरै लामो भयो। कृपया एडमिनसँग कुरा गर्नुहोस्।')
    const open = leaves.filter((leave) => OPEN.includes(leave.status))
    // The first and the second half of one day can be two requests.
    if (open.some((leave) => leave.start_date <= end && leave.end_date >= start && !(half && leave.half && leave.half !== half))) return fail('यीमध्ये कुनै दिनको छुट्टी वा अनुरोध पहिल्यै छ।', 409)
    const kind = body?.collected === true ? 'collected' : 'annual'
    if (kind === 'collected') {
      const { left } = (await readCollected(db, me.id))(me.id)
      if (days > left) return fail(`तपाईंको ${showDays(Math.max(0, left))} बिदा जम्मा छ, तर यो ${showDays(days)} हो। थोरै दिन छान्नुहोस्, वा जम्मा बिदा बिना माग्नुहोस्।`, 409)
    }
    const { count, error: countError } = await db.from('staff_leave').select('id', { count: 'exact', head: true }).eq('employee_id', me.id).gte('created_at', new Date(Date.now() - 86_400_000).toISOString())
    if (countError) throw countError
    if ((count || 0) >= 10) return fail('आज तपाईंले १० वटा अनुरोध पठाइसक्नुभयो। कृपया हेडसँग कुरा गर्नुहोस्।', 429)
    const { data, error } = await db.from('staff_leave').insert({ employee_id: me.id, kind, half, start_date: start, end_date: end, days, reason }).select('*').single()
    if (error?.code === '23505') return fail('यो अनुरोध पहिल्यै पठाइसकियो।', 409)
    if (error) throw error
    const mailed = await mailLeaveRequest(db, me, { ...(data as Leave), days }).catch(() => false)
    return reply({ success: true, days, mailed }, 201)
  } catch (error) { return broken('leave not saved', error) }
}

/** approve or reject: a head or the super admin. cancel: the person who asked. */
export async function PATCH(request: Request) {
  const access = await allow(request, 'any')
  if (!access.ok) return access.response
  const { person, db } = access
  const body = await request.json().catch(() => null)
  const action = body?.action, note = text(body?.note, 300)
  if (!isId(body?.id) || !['approve', 'reject', 'cancel'].includes(action)) return fail('अनुरोध मिलेन।')
  try {
    const { data, error } = await db.from('staff_leave').select('*, employees(id, full_name, email, level)').eq('id', body.id).maybeSingle()
    if (error) throw error
    const row = data as (Leave & { employees: Pick<Employee, 'id' | 'full_name' | 'email' | 'level'> }) | null
    const own = !!row && person.employee?.id === row.employee_id
    if (!row || (!own && !person.approver)) return fail('यो अनुरोध भेटिएन।', 404)
    if (action === 'cancel') {
      if (!own) return fail('माग्ने व्यक्तिले मात्र रद्द गर्न सक्छ।', 409)
      if (!OPEN.includes(row.status) || (row.status === 'approved' && row.start_date <= nepalDay())) return fail('यो छुट्टी अब रद्द गर्न मिल्दैन। कृपया हेडसँग कुरा गर्नुहोस्।', 409)
    } else if (!mayDecide(person, row.employees)) return fail(own ? 'तपाईंको आफ्नै छुट्टीको जवाफ अरू कसैले दिनुपर्छ।' : person.admin ? ONLY_SUPER : 'हेडको छुट्टीको जवाफ सुपर एडमिनले दिनुहुन्छ।', 409)
    const status = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'cancelled'
    // Only when nobody else was faster.
    const { data: changed, error: updateError } = await db.from('staff_leave')
      .update({ status, ...(action === 'cancel' ? {} : { decided_by: personName(person), decided_at: new Date().toISOString(), decision_note: note }) })
      .eq('id', row.id).eq('status', action === 'cancel' ? row.status : 'waiting').select('id')
    if (updateError) throw updateError
    if (!changed?.length) return fail('यो अनुरोधको जवाफ कसैले दिइसक्यो। पृष्ठ फेरि खोल्नुहोस्।', 409)
    // Used days are taken from the collected ones, and come back when the leave is cancelled.
    if (action !== 'reject') await useCollected(db, { ...row, days: Number(row.days) }, action === 'approve')
    const mailed = action === 'cancel' ? undefined : await mailLeaveDecision(row.employees, { ...row, days: Number(row.days), status, decision_note: note }, personName(person)).catch(() => false)
    // The leave stays approved if this does not work. Then the approver is told to look at the schedule.
    const schedule = action === 'approve' ? await coverApprovedLeave(db, { ...row, days: Number(row.days), status: 'approved' }).catch((problem) => { broken('schedule not changed after leave', problem); return null }) : undefined
    return reply({ success: true, mailed, schedule })
  } catch (error) { return broken('leave not changed', error) }
}
