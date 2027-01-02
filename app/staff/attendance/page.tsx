import type { Metadata } from 'next'
import StaffAttendance from '@/components/StaffAttendance'

export const metadata: Metadata = { title: 'हाजिरी' }

export default function Page() {
  return <StaffAttendance />
}
