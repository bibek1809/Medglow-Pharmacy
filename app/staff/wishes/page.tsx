import type { Metadata } from 'next'
import StaffWishes from '@/components/StaffWishes'

export const metadata: Metadata = { title: 'इच्छा' }

export default function Page() {
  return <StaffWishes />
}
