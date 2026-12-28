import type { Metadata } from 'next'
import StaffWishes from '@/components/StaffWishes'

export const metadata: Metadata = { title: 'Staff wishes' }

export default function Page() {
  return <StaffWishes />
}
