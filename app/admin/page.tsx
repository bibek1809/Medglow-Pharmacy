import type { Metadata } from 'next'
import AdminHome from '@/components/AdminHome'

export const metadata: Metadata = { title: 'Today' }

export default function Page() {
  return <AdminHome />
}
