import type { Metadata } from 'next'
import StaffSchedule from '@/components/StaffSchedule'

export const metadata: Metadata = { title: 'Schedule' }

export default function Page() {
  return <StaffSchedule />
}
