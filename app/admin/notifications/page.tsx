import type { Metadata } from 'next'
import StaffNotify from '@/components/StaffNotify'

export const metadata: Metadata = { title: 'Notifications' }

export default function Page() {
  return <StaffNotify />
}
