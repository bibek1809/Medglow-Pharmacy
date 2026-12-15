import CampBooking from '@/components/CampBooking'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { getCamps } from '@/lib/camp-bookings'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 300

export const metadata = pageMetadata({
  title: 'Free skin camp, free dental camp and blood test camp in Bhaktapur',
  description: 'Book your place at the MedGlow Pharmacy health camps in Dadhikot, Bhaktapur: free skin camp, free dental camp and blood test camp.',
  path: '/camps',
})

export default async function CampsPage() {
  const camps = await getCamps()
  return (
    <SiteShell>
      <div className="wrap py-8 sm:py-12">
        <PageHead name="Health camps" path="/camps" title="Book a health camp" text="Choose a camp, sign in with Google and fill in a few details. Our team confirms your place on WhatsApp." />
        <CampBooking camps={camps} />
      </div>
    </SiteShell>
  )
}
