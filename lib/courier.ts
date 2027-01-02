import { COURIER_PLACES } from '@/lib/delivery-store'
import { createAdminClient } from '@/lib/supabase/server'

// Enters an order at Nepal Can Move and reads how far the parcel is (their API documentation of 27 May 2026).
// The key is made by the shop in the portal of Nepal Can Move: Resources -> API Integration.
const token = () => process.env.NCM_API_TOKEN || ''
const base = () => (process.env.NODE_ENV === 'development' && process.env.NCM_API_URL) || 'https://portal.nepalcanmove.com/api'
export const courierReady = () => !!token()

const PICKUP_BRANCH = 'NAYA THIMI'
/** Their name of the branch, or '' when the place is not one of theirs. Their live list has the same 649 names in capital letters. */
export const branchOf = (name: string) => COURIER_PLACES.find((place) => place[1].toUpperCase() === name.trim().toUpperCase())?.[1].toUpperCase() ?? ''

const call = (path: string, body: unknown, wait: number) => fetch(`${base()}${path}`, { method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(wait), headers: { Authorization: `Token ${token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export type Parcel = { name: string; phone: string; cod: number; address: string; branch: string; number: string; instruction: string }
/** `unsure`: no clear answer, so the parcel may be there. It must not be sent again before somebody has looked in the portal. */
export async function sendParcel(parcel: Parcel): Promise<{ id: string } | { error: string; unsure?: boolean }> {
  const unsure = { error: 'Nepal Can Move gave no clear answer. Please look in their portal if the order is there.', unsure: true }
  try {
    const answer = await call('/v1/order/create', {
      name: parcel.name, phone: parcel.phone.replace(/^977/, ''), cod_charge: String(parcel.cod), address: parcel.address, fbranch: PICKUP_BRANCH, branch: parcel.branch,
      package: 'Skin and baby care', vref_id: parcel.number, instruction: parcel.instruction, delivery_type: 'Door2Door',
    }, 20_000)
    const data = await answer.json().catch(() => null)
    if (answer.ok) return /^\d{1,12}$/.test(String(data?.orderid ?? '')) ? { id: String(data.orderid) } : unsure
    if (answer.status === 401 || answer.status === 403) return { error: 'Nepal Can Move does not accept the key of the website. Please make a new one in their portal and put it in Vercel.' }
    if (answer.status === 429) return { error: 'Nepal Can Move is busy. Please try again in a few minutes.' }
    if (answer.status >= 500) return unsure
    const reasons = data?.Error && typeof data.Error === 'object' ? Object.values(data.Error).join(', ').slice(0, 200) : ''
    return { error: `Nepal Can Move did not take the order${reasons ? `: ${reasons}` : ''}.` }
  } catch { return unsure }
}

const ON_THE_WAY = ['Drop off Order Collected', 'Pickup Complete', 'Dispatched', 'Arrived', 'Sent for Delivery']
let asked = 0
/** Asks Nepal Can Move how far the parcels are, every 10 minutes at most, and moves the orders forward. */
export async function followParcels() {
  if (!courierReady() || Date.now() - asked < 600_000) return
  asked = Date.now()
  const db = createAdminClient()
  const { data, error } = await db.from('website_orders').select('id,status,status_history,courier_id,courier_status').is('deleted_at', null).in('status', ['accepted', 'medipro', 'courier', 'packed', 'out_for_delivery']).not('courier_id', 'is', null).limit(300)
  const orders = (data || []).filter((order) => /^\d+$/.test(order.courier_id))
  if (error || !orders.length) return
  const answer = await call('/v1/orders/statuses', { orders: orders.map((order) => Number(order.courier_id)) }, 15_000)
  const result = answer.ok ? (await answer.json())?.result : null
  if (!result) return
  for (const order of orders) {
    const news = String(result[order.courier_id] ?? '').slice(0, 60)
    if (!news || news === order.courier_status) continue
    const status = news === 'Delivered' ? 'delivered' : ON_THE_WAY.includes(news) ? 'out_for_delivery' : order.status, at = new Date().toISOString()
    await db.from('website_orders').update({ courier_status: news, ...(status === order.status ? {} : { status, updated_at: at, status_history: [...(order.status_history || []), { status, at, by: 'Nepal Can Move', name: 'Nepal Can Move' }] }) }).eq('id', order.id).eq('status', order.status)
  }
}
