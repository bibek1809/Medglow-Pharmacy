import Link from '@/components/AppLink'
import { ArrowRight, Baby, HeartPulse, Sparkles, TestTube, type LucideIcon } from 'lucide-react'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Pharmacy services in Dadhikot, Bhaktapur',
  description: 'Skin care guidance, blood sample collection, baby care help and health camps at MedGlow Pharmacy in Dadhikot, Bhaktapur.',
  path: '/services',
})

const SERVICES: { title: string; text: string; icon: LucideIcon; href: string; action: string }[] = [
  { title: 'Skin care guidance', text: 'Tell us your skin type and budget. We suggest a simple routine with products that suit you.', icon: Sparkles, href: '/routine', action: 'Find my routine' },
  { title: 'Blood sample collection', text: 'Routine blood tests with sample collection at our store, and help to understand the next step.', icon: TestTube, href: '/contact', action: 'Ask about a test' },
  { title: 'Baby care help', text: 'Find the right diaper size, gentle bath products and everyday care for your little one.', icon: Baby, href: '/shop/baby-care', action: 'See baby care' },
  { title: 'Health camps', text: 'Free skin camp, free dental camp and blood test camp. Book your place online.', icon: HeartPulse, href: '/camps', action: 'Book a camp' },
]

export default function ServicesPage() {
  return (
    <SiteShell>
      <div className="wrap py-8 sm:py-12">
        <PageHead name="Services" path="/services" title="Our services" text="Come to our shop in Dadhikot, or start here." />
        <ul className="mt-10 grid gap-x-14 border-t border-border md:grid-cols-2">
          {SERVICES.map(({ title, text, icon: Icon, href, action }) => (
            <li key={title} className="border-b border-border py-8">
              <h2 className="flex items-center gap-3 text-xl font-semibold"><Icon className="size-6 shrink-0 text-primary" aria-hidden="true" />{title}</h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
              <Link href={href} className="text-link mt-4 inline-flex items-center gap-2">{action}<ArrowRight className="size-4" aria-hidden="true" /></Link>
            </li>
          ))}
        </ul>
      </div>
    </SiteShell>
  )
}
