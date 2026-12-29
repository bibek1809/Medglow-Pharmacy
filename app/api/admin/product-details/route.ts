import { getTeamMember } from '@/lib/admin-auth'
import { cleanDetails, type SavedDetails } from '@/lib/pack-details'
import { refreshProducts } from '@/lib/refresh-website'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

const bad = (error: string, status = 400) => Response.json({ error }, { status })

/** Everybody in the team may change what stands on the pack: admins and all employees. Nothing else of the product changes here. */
export async function PATCH(request: Request) {
  const member = await getTeamMember()
  if (!member) return bad('Please log in first.', 403)
  if (!isTrustedMutationOrigin(request)) return bad('Untrusted request origin', 403)
  const body = await request.json().catch(() => null)
  if (typeof body?.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.id) || !body.details || typeof body.details !== 'object') return bad('Invalid product.')
  if (body.details.expiry && !cleanDetails(body.details).expiry) return bad('Choose the month and year of the expiry date.')

  const db = createAdminClient()
  const { data: before, error: readError } = await db.from('catalog_products').select('*').eq('id', body.id).maybeSingle()
  if (readError) return bad('This could not be saved. Please try again.', 503)
  if (!before) return bad('This product was deleted by someone else. Refresh the page.', 409)
  // The new column comes with supabase/migrations/20261229200000_pack_details.sql.
  if (!('details' in before)) return bad('Pack details are not switched on in the database yet.', 503)
  const old = (before.details || {}) as SavedDetails
  if ((old.at || '') !== (body.seen || '')) return bad(`${old.by || 'Somebody'} changed these details a moment ago. Close this window, reload the page and try again.`, 409)

  const details: SavedDetails = { ...cleanDetails(body.details), by: member.user.email || 'team', at: new Date().toISOString() }
  const { data, error } = await db.from('catalog_products').update({ details }).eq('id', body.id).select('id')
  if (error) { console.error('Pack details could not be saved', error.code); return bad('This could not be saved. Please try again.', 503) }
  if (!data?.length) return bad('This product was deleted by someone else. Refresh the page.', 409)
  refreshProducts([before])
  return Response.json({ details })
}
