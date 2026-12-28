import type { Metadata } from 'next'
import StaffHome from '@/components/StaffHome'

export const metadata: Metadata = { title: 'My staff page' }

export default function Page() {
  return <StaffHome />
}
