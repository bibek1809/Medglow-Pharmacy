import CustomerAccount from '@/components/CustomerAccount'
import SiteShell, { Breadcrumbs } from '@/components/SiteShell'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata({ title: 'My account', description: 'Your MedGlow Pharmacy orders and camp bookings.', path: '/account', index: false })

export default function AccountPage() {
  return (
    <SiteShell>
      <div className="wrap max-w-3xl py-8 sm:py-12">
        <Breadcrumbs steps={[{ name: 'Home', path: '/' }, { name: 'My account' }]} />
        <CustomerAccount />
      </div>
    </SiteShell>
  )
}
