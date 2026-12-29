import { getAdminUser, getViewer } from '@/lib/admin-auth'
import { cleanOwn, cleanSettings, getFestivalSettings, isRange, MOST_OWN, saveFestivalSettings } from '@/lib/festival-store'
import { comingFestivals, festivalNow, isPercent, nepalDay, type FestivalSettings } from '@/lib/festivals'
import { refreshWebsite } from '@/lib/refresh-website'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

export const dynamic = 'force-dynamic'
const noAnswer = () => Response.json({ error: 'The festival settings could not be opened. Please try again.' }, { status: 503 })
const denied = () => Response.json({ error: 'Admin access required' }, { status: 403 })

export async function GET() {
  if (!(await getViewer())) return denied()
  const settings = await getFestivalSettings(true)
  return settings ? answer(settings) : noAnswer()
}
const answer = (settings: FestivalSettings) => Response.json({ festivals: comingFestivals(settings), now: festivalNow(settings)?.key ?? null }, { headers: { 'Cache-Control': 'no-store' } })

const WRONG_PERCENT = 'Choose an offer from 1% to 10%.'
const WRONG_DAYS = 'The last day must be after the first day, and a festival can take 45 days at most.'
/** Saves and answers with the new list, so the page shows exactly what was saved. */
async function save(value: unknown) {
  const settings = cleanSettings(value)
  try { await saveFestivalSettings(settings) } catch (error) { console.error('Festival settings could not be saved', error); return Response.json({ error: 'This could not be saved. Please try again.' }, { status: 503 }) }
  refreshWebsite()
  return answer(settings)
}

/** Adds a festival of the team, or changes one when its id is sent. */
export async function POST(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null)
  const settings = await getFestivalSettings(true)
  if (!settings) return noAnswer()
  const old = body?.id ? settings.own.find(({ id }) => id === body.id) : undefined
  if (body?.id && !old) return Response.json({ error: 'This festival is not in the list any more. Reload the page.' }, { status: 409 })
  if (!old && settings.own.length >= MOST_OWN) return Response.json({ error: `You can keep ${MOST_OWN} festivals of your own. Delete an old one first.` }, { status: 409 })
  if (!isRange(String(body?.start), String(body?.end))) return Response.json({ error: WRONG_DAYS }, { status: 400 })
  if (body.yearly !== true && String(body.end) < nepalDay(Date.now())) return Response.json({ error: 'These days are already over. Choose later days, or tick "Every year".' }, { status: 400 })
  const festival = cleanOwn({ ...body, id: old?.id || `own-${crypto.randomUUID().slice(0, 8)}` })
  if (!festival) return Response.json({ error: 'Please write a name and choose a picture and a colour.' }, { status: 400 })
  if (body.percent !== undefined && !isPercent(body.percent)) return Response.json({ error: WRONG_PERCENT }, { status: 400 })
  const percents = body.percent === undefined ? settings.percents : { ...settings.percents, [festival.id]: body.percent }
  return save({ ...settings, percents, own: old ? settings.own.map((item) => (item.id === old.id ? festival : item)) : [...settings.own, festival] })
}

/** Deletes a festival of the team. The ones that come with the website can only be switched off. */
export async function DELETE(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null)
  const settings = await getFestivalSettings(true)
  if (!settings) return noAnswer()
  if (!settings.own.some(({ id }) => id === body?.id)) return Response.json({ error: 'This festival is not in the list any more. Reload the page.' }, { status: 409 })
  return save({ ...settings, own: settings.own.filter(({ id }) => id !== body.id) })
}

/** Changes one festival: its mode, its offer percentage, its dates, or back to the automatic dates (dates: null). */
export async function PATCH(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null)
  const settings = await getFestivalSettings(true)
  if (!settings) return noAnswer()
  const festival = comingFestivals(settings).find((item) => item.key === body?.key)
  if (!festival) return Response.json({ error: 'This festival is not in the list any more. Reload the page.' }, { status: 409 })
  const modes: Record<string, unknown> = { ...settings.modes }, percents: Record<string, unknown> = { ...settings.percents }, dates: Record<string, unknown> = { ...settings.dates }
  if (body.mode !== undefined) {
    if (!['on', 'look', 'off'].includes(body.mode)) return Response.json({ error: 'Choose what the website should do.' }, { status: 400 })
    modes[festival.id] = body.mode
  }
  if (body.percent !== undefined) {
    if (!isPercent(body.percent)) return Response.json({ error: WRONG_PERCENT }, { status: 400 })
    percents[festival.id] = body.percent
  }
  if (festival.own && body.dates !== undefined) return Response.json({ error: 'Press Edit to change the days of your own festival.' }, { status: 400 })
  if (body.dates === null) delete dates[festival.key]
  else if (body.dates !== undefined) {
    const [start, end] = Array.isArray(body.dates) ? body.dates.map(String) : ['', '']
    if (!isRange(start, end)) return Response.json({ error: WRONG_DAYS }, { status: 400 })
    dates[festival.key] = [start, end]
  }
  return save({ ...settings, modes, percents, dates })
}
