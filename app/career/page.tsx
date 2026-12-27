import CareerForm from '@/components/CareerForm'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Career and jobs in Bhaktapur',
  description: 'Work with MedGlow Pharmacy in Dadhikot, Bhaktapur. Apply by email as a pharmacy assistant, social media expert or content creator.',
  path: '/career',
})

export default function CareerPage() {
  return (
    <SiteShell>
      <div className="wrap py-8 sm:py-12">
        <PageHead name="Career" path="/career" title="Work with MedGlow" text="Join our pharmacy team in Dadhikot, Bhaktapur. Choose a job, fill in a few details and send us your CV by email." />
        <CareerForm />
      </div>
    </SiteShell>
  )
}
