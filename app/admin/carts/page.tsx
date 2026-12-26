import type { Metadata } from 'next'
import AdminCarts from '@/components/AdminCarts'

export const metadata: Metadata = { title: 'Carts not ordered' }

export default function Page() {
  return <AdminCarts />
}
