import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import AdminLogin from '@/components/AdminLogin'
import AdminShell from '@/components/AdminShell'
import { isGoogleLoginOn } from '@/lib/account'
import { getViewer, isAdminUser, isStaffUser } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { default: 'Admin', template: '%s | MedGlow admin' }, robots: { index: false, follow: false, nocache: true } }

// Every page here shows the login form until somebody of the team is signed in. Employees look, admins change.
// The pages hold no data themselves: each admin API checks the login again.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await getViewer().catch(() => null)
  return user ? <AdminShell email={user.email || ''} admin={isAdminUser(user)} staff={isStaffUser(user)}>{children}</AdminShell> : <AdminLogin googleOn={await isGoogleLoginOn()} />
}
