export type OrderChannel = 'whatsapp' | 'website'
type History = { status: string; at: string; by?: string }[] | null | undefined

/**
 * Where the team answers an order. Every order starts as "website": the team calls the customer.
 * It becomes "whatsapp" when the customer opens it in WhatsApp. The website cannot see whether the message was really sent,
 * so the team can change it. The newest entry in the history of the order counts.
 */
export const orderChannel = (history: History): OrderChannel =>
  ((history || []).findLast((entry) => entry.status === 'whatsapp' || entry.status === 'website')?.status as OrderChannel | undefined) ?? 'website'
