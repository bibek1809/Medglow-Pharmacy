import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import AdminLogin from '@/components/AdminLogin'
import StaffShell from '@/components/StaffShell'
import { isGoogleLoginOn } from '@/lib/account'
import { getSignedIn, isAdminUser, isStaffUser } from '@/lib/admin-auth'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: { default: 'My staff page', template: '%s | MedGlow staff' }, robots: { index: false, follow: false, nocache: true } }

// The pages hold no data themselves: each address under /api/staff checks the login and the staff list again.
export default async function StaffLayout({ children }: { children: ReactNode }) {
  const user = await getSignedIn()
  if (!isAdminUser(user) && !isStaffUser(user)) return <AdminLogin staff googleOn={await isGoogleLoginOn()} />
  return <StaffShell>{children}</StaffShell>
}
