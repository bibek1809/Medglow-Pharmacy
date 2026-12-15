import { siteConfig } from '@/lib/site-config'

export default function WhatsAppFloat() {
  return <a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer" aria-label="Chat with MedGlow Pharmacy on WhatsApp" className="fixed bottom-6 left-4 z-40 hidden size-12 sm:inline-flex items-center justify-center rounded-full bg-emerald-700 text-xs font-bold text-white shadow-lg transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"><span aria-hidden="true">WA</span><span className="sr-only">Open WhatsApp chat</span></a>
}
