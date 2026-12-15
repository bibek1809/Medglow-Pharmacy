import type { Metadata } from 'next'
import AdminOrders from '@/components/AdminOrders'

export const metadata: Metadata = { title: 'Orders' }

export default function Page() {
  return <AdminOrders />
}
