import type { Metadata } from 'next'
import StaffApprovals from '@/components/StaffApprovals'

export const metadata: Metadata = { title: 'Approvals' }

export default function Page() {
  return <StaffApprovals />
}
