import type { SocialChannel } from '@/lib/chat-types'

/** `id` is the chat in Social media. Without it the team wrote the order down from another app, for example TikTok. */
export type OrderChat = { id?: string; channel: SocialChannel }

export type OrderChannel = 'whatsapp' | 'website'
type History = { status: string; at: string; by?: string; chat?: OrderChat }[] | null | undefined

/**
 * Where the team answers an order. Every order starts as "website": the team calls the customer.
 * It becomes "whatsapp" when the customer opens it in WhatsApp. The website cannot see whether the message was really sent,
 * so the team can change it. The newest entry in the history of the order counts.
 */
export const orderChannel = (history: History): OrderChannel =>
  ((history || []).findLast((entry) => entry.status === 'whatsapp' || entry.status === 'website')?.status as OrderChannel | undefined) ?? 'website'

/** The platform on which the customer asked for an order that the team wrote down, or null. */
export const orderChat = (history: History) => (history || []).find((entry) => entry.status === 'chat')?.chat ?? null

/** Where an order comes from: a platform of social media (also a website order that was sent on WhatsApp), or null for the website. */
export const orderSocial = (history: History): SocialChannel | null => orderChat(history)?.channel ?? (orderChannel(history) === 'whatsapp' ? 'whatsapp' : null)
