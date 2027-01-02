import type { Metadata } from 'next'
import StaffHome from '@/components/StaffHome'

export const metadata: Metadata = { title: 'मेरो पृष्ठ' }

export default function Page() {
  return <StaffHome />
}
