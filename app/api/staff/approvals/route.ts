import { after } from 'next/server'
import { text } from '@/lib/form-input'
import { allow, broken, fail, isId, mayDecide, ONLY_SUPER, personName, readAttendance, readEmployees, readLeave, readSchedules, reply, settleDays } from '@/lib/staff'
import { nepaliLabel } from '@/lib/staff-months'
import { addDays, nepalDay, shiftFinder, type Attendance, type Leave } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

/** What waits for a head or the super admin, and who is in the shop today. No salaries and no private details here. */
export async function GET(request: Request) {
  const access = await allow(request, 'approver')
  if (!access.ok) return access.response
  const { person, db } = access
  try {
    const today = nepalDay()
    const [staff, waitingLeave, waitingChecks, todayRows, todayLeave, schedules] = await Promise.all([
      readEmployees(db),
      db.from('staff_leave').select('*').eq('status', 'waiting').order('start_date').limit(200),
      db.from('staff_attendance').select('*').eq('status', 'waiting').order('work_date', { ascending: false }).limit(200),
      readAttendance(db, today, today), readLeave(db, today, addDays(today, 14)), readSchedules(db, today, today),
    ])
    if (waitingLeave.error || waitingChecks.error) throw waitingLeave.error || waitingChecks.error
    const byId = new Map(staff.map((row) => [row.id, row]))
    const withName = <T extends { employee_id: string }>(row: T) => { const who = byId.get(row.employee_id); return { ...row, name: who?.full_name || '', jobTitle: who?.job_title || '' } }
    const mine = (row: { employee_id: string }) => { const who = byId.get(row.employee_id); return !!who && mayDecide(person, who) }
    const active = staff.filter((row) => row.is_active && row.joined_on <= today)
    return reply({
      canDecide: person.roles || person.employee?.level === 'head', today, todayNepali: nepaliLabel(today),
      leaves: ((waitingLeave.data || []) as Leave[]).filter(mine).map((row) => ({ ...withName(row), days: Number(row.days), nepali: nepaliLabel(row.start_date) })),
      checks: ((waitingChecks.data || []) as Attendance[]).filter(mine).map(withName),
      team: active.map((row) => {
        const check = todayRows.find((item) => item.employee_id === row.id)
        const leave = todayLeave.find((item) => item.employee_id === row.id && item.status === 'approved' && item.start_date <= today && item.end_date >= today)
        return { id: row.id, name: row.full_name, jobTitle: row.job_title, level: row.level, partTime: row.part_time, shift: shiftFinder(row, schedules)(today), check_in: check?.check_in || null, check_out: check?.check_out || null, status: check?.status || null, leave: leave ? { kind: leave.kind, half: leave.half } : null }
      }),
      soon: todayLeave.filter((row) => row.status === 'approved' && row.end_date > today).map((row) => ({ id: row.id, name: byId.get(row.employee_id)?.full_name || '', start_date: row.start_date, end_date: row.end_date, half: row.half })),
    })
  } catch (error) { return broken('approvals not read', error) }
}

/** Approve or reject a check-in that did not come from the shop Wi-Fi. */
export async function PATCH(request: Request) {
  const access = await allow(request, 'approver')
  if (!access.ok) return access.response
  const { person, db } = access
  if (person.admin && !person.roles) return fail(ONLY_SUPER, 409)
  const body = await request.json().catch(() => null)
  if (!isId(body?.id) || !['approve', 'reject'].includes(body?.action)) return fail('Invalid request.')
  try {
    const { data, error } = await db.from('staff_attendance').select('id, updated_at, employees(id, level)').eq('id', body.id).maybeSingle()
    if (error) throw error
    const row = data as unknown as { id: string; updated_at: string; employees: { id: string; level: 'head' | 'senior' | 'associate' } } | null
    if (!row) return fail('This check-in was not found.', 404)
    if (!mayDecide(person, row.employees)) return fail('Someone else has to decide about this check-in.', 409)
    const { data: changed, error: updateError } = await db.from('staff_attendance')
      .update({ status: body.action === 'approve' ? 'approved' : 'rejected', decided_by: personName(person), note: text(body?.note, 200), updated_at: new Date().toISOString() })
      .eq('id', row.id).eq('status', 'waiting').eq('updated_at', row.updated_at).select('id')
    if (updateError) throw updateError
    if (!changed?.length) return fail('This check-in was just changed. Refresh the page.', 409)
    after(() => settleDays(db).catch((problem) => console.error('Collected days were not counted', problem?.code || 'unknown error')))
    return reply({ success: true })
  } catch (error) { return broken('check-in not decided', error) }
}
