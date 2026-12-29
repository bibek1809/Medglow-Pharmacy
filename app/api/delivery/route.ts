import { NO_DELIVERY } from '@/lib/delivery-places'
import { getDelivery } from '@/lib/delivery-store'

export const dynamic = 'force-dynamic'

/** What the checkout needs on top of the saved list of places: places of the shop, charges, and places that are switched off. */
export async function GET() {
  return Response.json((await getDelivery()) ?? NO_DELIVERY, { headers: { 'Cache-Control': 'no-store' } })
}
