import { InstagramIcon, TikTokIcon, WhatsAppIcon } from '@/components/BrandIcons'
import { CHANNEL_NAMES, type SocialChannel } from '@/lib/chat-types'

const COLOURS: Record<SocialChannel, string> = { whatsapp: 'bg-emerald-100 text-emerald-900', facebook: 'bg-blue-100 text-blue-900', instagram: 'bg-pink-100 text-pink-900', tiktok: 'bg-neutral-200 text-neutral-900' }

/** The platform a customer wrote on: its sign and its name, never only a colour. */
export default function ChannelTag({ channel }: { channel: SocialChannel }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${COLOURS[channel]}`}>
      {channel === 'whatsapp' ? <WhatsAppIcon className="size-3.5" /> : channel === 'instagram' ? <InstagramIcon className="size-3.5" /> : channel === 'tiktok' ? <TikTokIcon className="size-3.5" /> : <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="size-3.5"><path d="M13.5 21v-7.5H16l.5-3h-3V8.7c0-.9.4-1.7 1.7-1.7h1.4V4.3S15.4 4 14.2 4c-2.500 0-4.100 1.500-4.100 4.200v2.300H7.300v3h2.800V21z" /></svg>}
      {CHANNEL_NAMES[channel]}
    </span>
  )
}
