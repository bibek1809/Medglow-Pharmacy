import type { Metadata } from 'next'
import AdminTeam from '@/components/AdminTeam'

export const metadata: Metadata = { title: 'Team' }

export default function Page() {
  return <AdminTeam />
}
