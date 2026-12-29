import type { Metadata } from 'next'
import AdminDelivery from '@/components/AdminDelivery'

export const metadata: Metadata = { title: 'Delivery places' }

export default function Page() {
  return <AdminDelivery />
}
