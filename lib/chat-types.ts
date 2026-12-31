/** The platforms whose chats come into Social media. */
export type ChatChannel = 'whatsapp' | 'facebook' | 'instagram'
/** Where an order can come from. TikTok chats stay in the TikTok app until TikTok allows the connection. */
export type SocialChannel = ChatChannel | 'tiktok'
export const CHAT_CHANNELS: ChatChannel[] = ['whatsapp', 'facebook', 'instagram']
export const SOCIAL_CHANNELS: SocialChannel[] = [...CHAT_CHANNELS, 'tiktok']
export const CHANNEL_NAMES: Record<SocialChannel, string> = { whatsapp: 'WhatsApp', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' }

export type Chat = {
  id: string; channel: ChatChannel; contact_id: string; contact_name: string; contact_phone: string; status: 'open' | 'done'
  assigned_to: string | null; assigned_name: string; last_text: string; last_from: 'customer' | 'team'
  order_number: string; last_message_at: string; last_customer_at: string; seen_at: string
}
export type ChatMessage = {
  id: string; chat_id: string; sender: 'customer' | 'team' | 'note'; kind: 'text' | 'image' | 'audio' | 'video' | 'file' | 'deleted' | 'other' | 'order'
  body: string; media: { id?: string; url?: string; name?: string } | null; sent_by: string; status: '' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed'; error: string; sent_at: string
}

/** WhatsApp, Facebook and Instagram all deliver an answer only within 24 hours after the last message of the customer. */
export const ANSWER_MS = 24 * 3_600_000
export const answerUntil = (chat: Pick<Chat, 'last_customer_at'>) => Date.parse(chat.last_customer_at) + ANSWER_MS

/** Old chats are erased by themselves after this many days without a message. */
export const CHAT_DAYS = 90

/** The longest answer. Instagram counts bytes, and one Nepali letter has three. */
export function tooLong(channel: ChatChannel, text: string) {
  if (channel === 'instagram') return new TextEncoder().encode(text).length > 1000
  return text.length > (channel === 'facebook' ? 2000 : 4000)
}

export const isUuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
export const chatName = (chat: Pick<Chat, 'channel' | 'contact_name' | 'contact_phone'>) => chat.contact_name || (chat.contact_phone ? `+${chat.contact_phone}` : `${CHANNEL_NAMES[chat.channel]} customer`)
