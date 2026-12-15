import type { Metadata } from 'next'
import AdminNews from '@/components/AdminNews'

export const metadata: Metadata = { title: 'Notices' }

export default function Page() {
  return <AdminNews />
}
