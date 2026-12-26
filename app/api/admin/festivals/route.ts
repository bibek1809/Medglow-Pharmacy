import { getAdminUser } from '@/lib/admin-auth'
import { cleanSettings, getFestivalSettings, isRange, saveFestivalSettings } from '@/lib/festival-store'
import { comingFestivals, festivalNow } from '@/lib/festivals'
import { refreshWebsite } from '@/lib/refresh-website'
import { isTrustedMutationOrigin } from '@/lib/request-origin'

export const dynamic = 'force-dynamic'
const noAnswer = () => Response.json({ error: 'The festival settings could not be opened. Please try again.' }, { status: 503 })
const denied = () => Response.json({ error: 'Admin access required' }, { status: 403 })

export async function GET() {
  if (!(await getAdminUser())) return denied()
  const settings = await getFestivalSettings(true)
  if (!settings) return noAnswer()
  return Response.json({ festivals: comingFestivals(settings), now: festivalNow(settings)?.key ?? null }, { headers: { 'Cache-Control': 'no-store' } })
}

/** Changes one festival: its mode, its dates, or back to the automatic dates (dates: null). */
export async function PATCH(request: Request) {
  if (!isTrustedMutationOrigin(request)) return Response.json({ error: 'Untrusted request origin' }, { status: 403 })
  if (!(await getAdminUser())) return denied()
  const body = await request.json().catch(() => null)
  const settings = await getFestivalSettings(true)
  if (!settings) return noAnswer()
  const festival = comingFestivals(settings).find((item) => item.key === body?.key)
  if (!festival) return Response.json({ error: 'This festival is not in the list any more. Reload the page.' }, { status: 409 })
  const modes: Record<string, unknown> = { ...settings.modes }, dates: Record<string, unknown> = { ...settings.dates }
  if (body.mode !== undefined) {
    if (!['on', 'look', 'off'].includes(body.mode)) return Response.json({ error: 'Choose what the website should do.' }, { status: 400 })
    modes[festival.id] = body.mode
  }
  if (body.dates === null) delete dates[festival.key]
  else if (body.dates !== undefined) {
    const [start, end] = Array.isArray(body.dates) ? body.dates.map(String) : ['', '']
    if (!isRange(start, end)) return Response.json({ error: 'The last day must be after the first day, and a festival can take 45 days at most.' }, { status: 400 })
    dates[festival.key] = [start, end]
  }
  try { await saveFestivalSettings(cleanSettings({ modes, dates })) } catch (error) { console.error('Festival settings could not be saved', error); return Response.json({ error: 'This could not be saved. Please try again.' }, { status: 503 }) }
  refreshWebsite()
  return Response.json({ ok: true })
}
