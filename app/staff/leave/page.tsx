import type { Metadata } from 'next'
import StaffLeave from '@/components/StaffLeave'

export const metadata: Metadata = { title: 'Leave' }

export default function Page() {
  return <StaffLeave />
}
