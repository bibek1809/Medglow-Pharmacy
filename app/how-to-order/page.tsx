import Link from '@/components/AppLink'
import { WhatsAppIcon } from '@/components/BrandIcons'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { pageMetadata } from '@/lib/seo'
import { siteConfig } from '@/lib/site-config'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'How to order',
  description: 'Order skin care and baby care from MedGlow Pharmacy in four steps: fill your cart, sign in, send the order on WhatsApp, and we confirm and deliver in Nepal.',
  path: '/how-to-order',
})

const STEPS = [
  { title: 'Add products to your cart', text: 'Prices are in Nepali rupees.' },
  { title: 'Sign in and tell us where to deliver', text: 'Sign in with Google. Your cart and delivery details are saved for next time.' },
  { title: 'Send the order on WhatsApp', text: 'We type the message for you. You only press Send.' },
  { title: 'We confirm and deliver', text: 'Our team checks stock, then tells you the delivery charge and how to pay.' },
]

export default function HowToOrderPage() {
  return (
    <SiteShell>
      <div className="wrap max-w-3xl py-8 sm:py-12">
        <PageHead name="How to order" path="/how-to-order" title="How to order" text="Four steps, and you never pay on the website." />
        <ol className="mt-10 border-t border-border">
          {STEPS.map((step, index) => <li key={step.title} className="flex gap-5 border-b border-border py-7"><span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground" aria-hidden="true">{index + 1}</span><div><h2 className="text-xl font-semibold">{step.title}</h2><p className="mt-1 leading-relaxed text-muted-foreground">{step.text}</p></div></li>)}
        </ol>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/shop" className="btn btn-primary">Shop products</Link>
          <a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><WhatsAppIcon className="size-4" />Order by chat</a>
        </div>
        <p className="mt-8 max-w-xl text-sm leading-relaxed text-muted-foreground">Only skin care, hair care and baby care are sold online. Prescription medicines need a valid prescription and a visit to our counter.</p>
      </div>
    </SiteShell>
  )
}
