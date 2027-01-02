import type { Metadata } from 'next'
import StaffNotify from '@/components/StaffNotify'

export const metadata: Metadata = { title: 'सूचना' }

export default function Page() {
  return <StaffNotify />
}
