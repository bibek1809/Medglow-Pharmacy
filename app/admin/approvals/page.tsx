import type { Metadata } from 'next'
import StaffApprovals from '@/components/StaffApprovals'

export const metadata: Metadata = { title: 'छुट्टी र चेक इन' }

export default function Page() {
  return <StaffApprovals />
}
