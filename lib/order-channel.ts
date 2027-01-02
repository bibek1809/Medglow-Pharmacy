export type OrderChannel = 'whatsapp' | 'website'
type History = { status: string; at: string; by?: string }[] | null | undefined

/**
 * Where the team answers an order. Every order starts as "website": the team calls the customer.
 * It becomes "whatsapp" when the customer opens it in WhatsApp. The website cannot see whether the message was really sent,
 * so the team can change it. The newest entry in the history of the order counts.
 */
export const orderChannel = (history: History): OrderChannel =>
  ((history || []).findLast((entry) => entry.status === 'whatsapp' || entry.status === 'website')?.status as OrderChannel | undefined) ?? 'website'

/** Where an order came from. "website": the customer ordered here. All others were added by the team. */
export const ORDER_SOURCES = { website: 'Website', whatsapp: 'WhatsApp', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', phone: 'Phone call', shop: 'In the shop' } as const
export type OrderSource = keyof typeof ORDER_SOURCES
/** The tag on an order: an order from the website shows where the team answers it, an added one where it came from. */
export const orderTag = (order: { source?: string | null; status_history?: History }): OrderSource =>
  order.source && order.source !== 'website' && Object.hasOwn(ORDER_SOURCES, order.source) ? order.source as OrderSource : orderChannel(order.status_history)
