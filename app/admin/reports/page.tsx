import type { Metadata } from 'next'
import AdminReportsTab from '@/components/AdminReportsTab'

export const metadata: Metadata = { title: 'Reports' }

export default function Page() {
  return <AdminReportsTab />
}
