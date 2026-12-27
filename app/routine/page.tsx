import RoutineFinder from '@/components/RoutineFinder'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Find your skin care routine',
  description: 'Tell us your skin type, your main concern and your budget. Get a simple morning and night skin care routine with products and prices in Nepal.',
  path: '/routine',
})

export default function RoutinePage() {
  return (
    <SiteShell>
      <div className="wrap py-8 sm:py-12">
        <PageHead name="Find my routine" path="/routine" title="Find your routine" text="Answer three quick questions. GlowMaya, our AI assistant, gives you a morning and night routine with products and prices from our store." />
        <RoutineFinder />
      </div>
    </SiteShell>
  )
}
