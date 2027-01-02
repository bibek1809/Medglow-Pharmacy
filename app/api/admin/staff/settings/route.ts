import { text } from '@/lib/form-input'
import { allow, broken, fail, internetAddress, ONLY_SUPER, isAtShop, readHolidays, readSettings, reply } from '@/lib/staff'
import { nepaliLabel } from '@/lib/staff-months'
import { addDays, isDay, nepalDay } from '@/lib/staff-types'

export const dynamic = 'force-dynamic'

const MAX_NETWORKS = 5

export async function GET(request: Request) {
  const access = await allow(request, 'admin')
  if (!access.ok) return access.response
  try {
    const settings = await readSettings(access.db), today = nepalDay()
    const holidays = await readHolidays(access.db, addDays(today, -400), addDays(today, 800))
    // The shop computer needs only the holidays.
    if (!access.person.roles) return reply({ holidays: holidays.map((holiday) => ({ ...holiday, nepali: nepaliLabel(holiday.day) })) })
    return reply({ settings, address: internetAddress(request), atShop: isAtShop(request, settings), holidays: holidays.map((holiday) => ({ ...holiday, nepali: nepaliLabel(holiday.day) })) })
  } catch (error) { return broken('settings not read', error) }
}

export async function PUT(request: Request) {
  const access = await allow(request, 'admin')
  if (!access.ok) return access.response
  const { db, person } = access
  if (!person.roles) return fail(ONLY_SUPER, 409)
  const body = await request.json().catch(() => null)
  const updated_at = new Date().toISOString()
  try {
    if (body?.action === 'network-add') {
      const { shop_networks } = await readSettings(db), address = internetAddress(request)
      if (address === 'unknown') return fail('इन्टरनेटको ठेगाना पढ्न सकिएन।', 409)
      if (shop_networks.some((network) => network.address === address)) return fail('यो Wi-Fi पहिल्यै सेभ छ।', 409)
      const list = [{ address, saved_at: updated_at, saved_by: person.user.email || '' }, ...shop_networks].slice(0, MAX_NETWORKS)
      const { error } = await db.from('staff_settings').update({ shop_networks: list, updated_at }).eq('id', 1)
      if (error) throw error
    } else if (body?.action === 'network-remove') {
      const { shop_networks } = await readSettings(db)
      const { error } = await db.from('staff_settings').update({ shop_networks: shop_networks.filter((network) => network.address !== body.address), updated_at }).eq('id', 1)
      if (error) throw error
    } else if (body?.action === 'holiday-add') {
      const name = text(body.name, 80)
      if (!isDay(body.day) || !name) return fail('कृपया दिन छान्नुहोस् र नाम लेख्नुहोस्।')
      const { error } = await db.from('staff_holidays').upsert({ day: body.day, name })
      if (error) throw error
    } else if (body?.action === 'holiday-remove') {
      if (!isDay(body.day)) return fail('दिन मिलेन।')
      const { error } = await db.from('staff_holidays').delete().eq('day', body.day)
      if (error) throw error
    } else if (body?.action === 'rules') {
      const hours = Number(body.hours_per_day)
      if (!(hours >= 1 && hours <= 16)) return fail('काम गर्ने घण्टा १ देखि १६ बीच हुनुपर्छ।')
      const change = { hours_per_day: hours, updated_at }
      const { error } = await db.from('staff_settings').update(change).eq('id', 1)
      if (error) throw error
    } else return fail('अनुरोध मिलेन।')
    return reply({ success: true })
  } catch (error) { return broken('settings not saved', error) }
}
