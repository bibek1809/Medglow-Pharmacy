import type { Metadata } from 'next'
import Link from 'next/link'
import AdminOrders from '@/components/AdminOrders'
import { getAdminUser } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Orders | MedGlow Admin', robots: { index: false, follow: false } }

export default async function AdminOrdersPage() {
  const admin = await getAdminUser()
  if (!admin) {
    return <main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="text-2xl font-semibold">Admin login required</h1><p className="mt-3 text-sm text-muted-foreground">Log in on the admin panel first, then come back to this page.</p><Link href="/#admin" className="mt-6 inline-flex rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground">Open admin login</Link></main>
  }
  return <AdminOrders adminEmail={admin.email || ''} />
}
