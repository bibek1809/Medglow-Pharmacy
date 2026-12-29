import type { Metadata } from 'next'
import AdminNumbers from '@/components/AdminNumbers'
import { AdminHeading } from '@/components/AdminShell'
import { getSuperAdmin } from '@/lib/admin-auth'

export const metadata: Metadata = { title: 'Website numbers' }

export default async function Page() {
  return (await getSuperAdmin().catch(() => null)) ? <AdminNumbers /> : <AdminHeading title="Only for the super admin" text="You cannot open this page." />
}
