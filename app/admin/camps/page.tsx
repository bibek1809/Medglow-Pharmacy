import type { Metadata } from 'next'
import AdminCamps from '@/components/AdminCamps'

export const metadata: Metadata = { title: 'Camps' }

export default function Page() {
  return <AdminCamps />
}
