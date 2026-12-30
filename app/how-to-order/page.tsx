import Link from '@/components/AppLink'
import { WhatsAppIcon } from '@/components/BrandIcons'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { pageMetadata } from '@/lib/seo'
import { siteConfig } from '@/lib/site-config'
import { DELIVERY_PARTNER, FREE_DELIVERY_FROM, HOLD_CHARGE, OFFICE_LESS } from '@/lib/delivery-places'
import { formatNPR } from '@/lib/product-types'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'How to order',
  description: 'Order skin care and baby care from MedGlow Pharmacy in four steps: fill your cart, sign in, place the order, confirm it on WhatsApp or by phone, and we deliver in Nepal.',
  path: '/how-to-order',
})

const STEPS = [
  { title: 'Add products to your cart', text: 'Prices are in Nepali rupees.' },
  { title: 'Sign in and tell us where to deliver', text: 'Sign in with Google. Your cart and delivery details are saved for next time.' },
  { title: 'Place the order', text: 'WhatsApp opens with your order already typed. Press Send there. No WhatsApp? Take away the tick before you order, and our team calls you.' },
  { title: 'We confirm and deliver', text: 'Our team checks stock and answers on WhatsApp or calls you to confirm how to pay, and the delivery charge if it was not shown. Until we accept the order, you can cancel it in My account.' },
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
          <a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><WhatsAppIcon className="size-4" />Ask a question</a>
        </div>
        <section className="mt-10 rounded-2xl border border-border p-5" aria-labelledby="delivery-title"><h2 id="delivery-title" className="text-lg font-semibold">Delivery with {DELIVERY_PARTNER}</h2><ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed text-muted-foreground"><li>Our delivery partner {DELIVERY_PARTNER} brings your order to your door. You see the charge in the cart when you choose your place.</li><li>From {formatNPR(FREE_DELIVERY_FROM)} the delivery is free.</li><li>You can also collect it at the {DELIVERY_PARTNER} office near you. A paid delivery is then {formatNPR(OFFICE_LESS)} less. Write “office” in the note of your order, or tell our team.</li><li>If you ask them to keep the parcel for later, they charge {formatNPR(HOLD_CHARGE)} for every 7 days. This is not in the delivery charge.</li></ul></section>
        <section className="mt-5 rounded-2xl border border-border p-5" aria-labelledby="damaged-title"><h2 id="damaged-title" className="text-lg font-semibold">Something arrived damaged?</h2><p className="mt-1 leading-relaxed text-muted-foreground">We change a damaged product. Open <Link href="/account" className="text-link">My account</Link>, choose the order and send us its details on WhatsApp with a photo of the damage, or call {siteConfig.phoneLabel}. We do not take back products for other reasons.</p></section>
        <p className="mt-8 max-w-xl text-sm leading-relaxed text-muted-foreground">Only skin care, hair care and baby care are sold online. Prescription medicines need a valid prescription and a visit to our counter.</p>
      </div>
    </SiteShell>
  )
}
