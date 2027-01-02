import { allow, broken, fail, isAtShop, readSettings, reply } from '@/lib/staff'
import { minutesWorked, nepalDay, type Attendance } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

/** Check in or check out. The time and the place come from the server, never from the phone. */
export async function POST(request: Request) {
  const access = await allow(request, 'employee')
  if (!access.ok) return access.response
  const { person, db } = access
  const me = person.employee!
  const body = await request.json().catch(() => null)
  const action = body?.action
  if (action !== 'in' && action !== 'out') return fail('कृपया चेक इन वा चेक आउट थिच्नुहोस्।')
  try {
    const now = new Date().toISOString(), today = nepalDay()
    if (me.joined_on > today) return fail('तपाईंको कामको पहिलो दिन आएको छैन।', 409)
    const atShop = isAtShop(request, await readSettings(db))
    if (action === 'in') {
      const { error } = await db.from('staff_attendance').insert({ employee_id: me.id, work_date: today, check_in: now, in_at_shop: atShop, status: atShop ? 'approved' : 'waiting', decided_by: atShop ? 'Shop Wi-Fi' : '' })
      if (error?.code === '23505') return fail('आज तपाईंको चेक इन भइसक्यो।', 409)
      if (error) throw error
      return reply({ success: true, atShop }, 201)
    }
    const { data, error } = await db.from('staff_attendance').select('*').eq('employee_id', me.id).eq('work_date', today).maybeSingle()
    if (error) throw error
    const row = data as Attendance | null
    if (!row) return fail('कृपया पहिला चेक इन गर्नुहोस्।', 409)
    if (row.status === 'rejected') return fail('आजको चेक इन स्वीकृत भएन। कृपया हेडसँग कुरा गर्नुहोस्।', 409)
    // A head's decision stays. Leaving from another place has to be looked at.
    const wasOnlyThePlace = !row.decided_by || row.decided_by === 'Shop Wi-Fi'
    const status = !atShop ? 'waiting' : row.in_at_shop && wasOnlyThePlace ? 'approved' : row.status
    const change = { check_out: now, out_at_shop: atShop, status, decided_by: status === 'approved' ? row.decided_by || 'Shop Wi-Fi' : '', updated_at: now }
    const { error: updateError } = await db.from('staff_attendance').update(change).eq('id', row.id)
    if (updateError) throw updateError
    return reply({ success: true, atShop, minutes: minutesWorked({ check_in: row.check_in, check_out: now }) })
  } catch (error) { return broken('check-in not saved', error) }
}
