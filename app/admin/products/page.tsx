import type { Metadata } from 'next'
import AdminCatalogueTab from '@/components/AdminCatalogueTab'

export const metadata: Metadata = { title: 'Products' }

export default function Page() {
  return <AdminCatalogueTab />
}
