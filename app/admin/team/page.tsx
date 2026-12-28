import type { Metadata } from 'next'
import AdminTeam from '@/components/AdminTeam'

export const metadata: Metadata = { title: 'Users and roles' }

export default function Page() {
  return <AdminTeam />
}
