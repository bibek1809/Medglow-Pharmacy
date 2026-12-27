import CampBooking from '@/components/CampBooking'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { getComingCamps } from '@/lib/camp-bookings'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Free skin camp, free dental camp and blood test camp in Bhaktapur',
  description: 'Book your place at the MedGlow Pharmacy health camps in Dadhikot, Bhaktapur: free skin camp, free dental camp and blood test camp.',
  path: '/camps',
})

export default async function CampsPage() {
  const camps = await getComingCamps()
  return (
    <SiteShell>
      <div className="wrap py-8 sm:py-12">
        <PageHead name="Health camps" path="/camps" title="Book a health camp" text="Choose a camp, sign in with Google and fill in a few details. Our team confirms your place on WhatsApp." />
        {camps.length ? <CampBooking camps={camps} /> : <p className="note-ok mt-10 max-w-xl">No camp is planned right now. The next one will be announced on this page.</p>}
      </div>
    </SiteShell>
  )
}
