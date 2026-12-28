import type { Metadata } from 'next'
import StaffApprovals from '@/components/StaffApprovals'

export const metadata: Metadata = { title: 'Leave and check-ins' }

export default function Page() {
  return <StaffApprovals />
}
