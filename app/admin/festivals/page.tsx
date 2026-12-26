import type { Metadata } from 'next'
import AdminFestivals from '@/components/AdminFestivals'

export const metadata: Metadata = { title: 'Festivals' }

export default function Page() {
  return <AdminFestivals />
}
