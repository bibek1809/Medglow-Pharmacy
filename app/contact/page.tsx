import { Clock, Mail, MapPin, Phone, Play, ReceiptText } from 'lucide-react'
import { WhatsAppIcon } from '@/components/BrandIcons'
import InquiryForm from '@/components/InquiryForm'
import SceneVideo from '@/components/SceneVideo'
import SiteShell, { JsonLd, PageHead } from '@/components/SiteShell'
import { COMPLAINT_DAYS } from '@/lib/form-input'
import { pageMetadata, pharmacySchema } from '@/lib/seo'
import { siteConfig } from '@/lib/site-config'
import { DIRECTIONS_VIDEO_ID } from '@/lib/videos'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Contact and directions',
  description: 'Visit MedGlow Pharmacy at Harsha Chowk, Dadhikot, Suryabinayak-4, Bhaktapur. Open every day, 7 am to 8 pm. Call or message us on WhatsApp.',
  path: '/contact',
})

export default function ContactPage() {
  const icon = 'mt-1 size-5 shrink-0 text-primary'
  return (
    <SiteShell>
      <JsonLd data={pharmacySchema} />
      <div className="wrap py-8 sm:py-12">
        <PageHead name="Contact" path="/contact" title="Come and see us in Dadhikot" text="Look for the MedGlow Pharmacy sign at Harsha Chowk." />
        <div className="mt-10 grid items-start gap-12 lg:grid-cols-2 lg:gap-16">
          <div>
            <address className="space-y-4 text-lg not-italic">
              <p className="flex gap-3"><MapPin className={icon} aria-hidden="true" />{siteConfig.address}</p>
              <p className="flex gap-3"><Clock className={icon} aria-hidden="true" />{siteConfig.hours}</p>
              <a href={`tel:${siteConfig.phone}`} className="flex gap-3 hover:text-primary hover:underline"><Phone className={icon} aria-hidden="true" />{siteConfig.phoneLabel}</a>
              <a href={`mailto:${siteConfig.email}`} className="flex gap-3 break-all hover:text-primary hover:underline"><Mail className={icon} aria-hidden="true" />{siteConfig.email}</a>
              <p className="flex gap-3"><ReceiptText className={icon} aria-hidden="true" />VAT number {siteConfig.vat}</p>
            </address>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={siteConfig.map} target="_blank" rel="noopener noreferrer" className="btn btn-primary"><MapPin className="size-4" aria-hidden="true" />Get directions</a>
              <a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-outline"><WhatsAppIcon className="size-4" />Message us</a>
            </div>
            <p className="mt-6 max-w-md text-muted-foreground">Something went wrong? Send us a complaint by phone, email, WhatsApp or the form on this page. We answer within {COMPLAINT_DAYS} days.</p>
            <a href={`${siteConfig.tiktok}/video/${DIRECTIONS_VIDEO_ID}`} target="_blank" rel="noopener noreferrer" className="text-link mt-6 inline-flex items-center gap-2"><Play className="size-4" aria-hidden="true" />Watch the way to our shop</a>
            <SceneVideo name="shop" width={720} height={720} label="3D animation of MedGlow Pharmacy in Harsha Chowk, moving from the street through the door, past the counter and along the shelves" className="mt-8 aspect-square w-full max-w-md rounded-3xl" />
          </div>
          <InquiryForm />
        </div>
      </div>
    </SiteShell>
  )
}
