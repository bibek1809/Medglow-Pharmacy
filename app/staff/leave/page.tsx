import type { Metadata } from 'next'
import StaffLeave from '@/components/StaffLeave'

export const metadata: Metadata = { title: 'छुट्टी' }

export default function Page() {
  return <StaffLeave />
}
