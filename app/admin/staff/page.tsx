import type { Metadata } from 'next'
import AdminStaff from '@/components/AdminStaff'

export const metadata: Metadata = { title: 'कर्मचारी' }

export default function Page() {
  return <AdminStaff />
}
