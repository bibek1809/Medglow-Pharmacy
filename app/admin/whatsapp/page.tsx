import type { Metadata } from 'next'
import AdminWhatsApp from '@/components/AdminWhatsApp'

export const metadata: Metadata = { title: 'WhatsApp alerts' }

export default function Page() {
  return <AdminWhatsApp />
}
