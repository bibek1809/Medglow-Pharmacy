import type { Metadata } from 'next'
import StaffApprovals from '@/components/StaffApprovals'

export const metadata: Metadata = { title: 'स्वीकृति' }

export default function Page() {
  return <StaffApprovals />
}
