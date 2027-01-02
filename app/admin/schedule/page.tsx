import type { Metadata } from 'next'
import StaffSchedule from '@/components/StaffSchedule'

export const metadata: Metadata = { title: 'ड्युटी तालिका' }

export default function Page() {
  return <StaffSchedule />
}
