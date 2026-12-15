import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import AdminLogin from '@/components/AdminLogin'
import AdminShell from '@/components/AdminShell'
import { isGoogleLoginOn } from '@/lib/account'
import { getAdminUser } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { default: 'Admin', template: '%s | MedGlow admin' }, robots: { index: false, follow: false, nocache: true } }

// Every admin page shows the login form until an admin is signed in.
// The pages hold no data themselves: each admin API checks the login again.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await getAdminUser().catch(() => null)
  return admin ? <AdminShell email={admin.email || ''}>{children}</AdminShell> : <AdminLogin googleOn={await isGoogleLoginOn()} />
}
