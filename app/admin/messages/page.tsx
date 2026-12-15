import type { Metadata } from 'next'
import AdminInquiries from '@/components/AdminInquiries'

export const metadata: Metadata = { title: 'Messages' }

export default function Page() {
  return <AdminInquiries />
}
