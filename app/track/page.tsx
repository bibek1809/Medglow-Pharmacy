import SiteShell, { Breadcrumbs } from '@/components/SiteShell'
import TrackOrder from '@/components/TrackOrder'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata({ title: 'Track your order', description: 'Check the status of your MedGlow Pharmacy website order.', path: '/track', index: false })

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams
  return (
    <SiteShell>
      <div className="wrap max-w-xl py-8 sm:py-12">
        <Breadcrumbs steps={[{ name: 'Home', path: '/' }, { name: 'Track order' }]} />
        <h1 className="mt-5 display">Track your order</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">Your order number starts with MG. It is in the WhatsApp message you sent us.</p>
        <TrackOrder initialOrder={typeof order === 'string' ? order.slice(0, 30) : ''} />
      </div>
    </SiteShell>
  )
}
