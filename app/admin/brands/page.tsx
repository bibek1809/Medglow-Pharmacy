import type { Metadata } from 'next'
import AdminBrands from '@/components/AdminBrands'

export const metadata: Metadata = { title: 'Brands' }

export default function Page() {
  return <AdminBrands />
}
