import type { Metadata } from 'next'
import StaffAttendance from '@/components/StaffAttendance'

export const metadata: Metadata = { title: 'Attendance' }

export default function Page() {
  return <StaffAttendance />
}
