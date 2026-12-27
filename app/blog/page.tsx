import BlogList from '@/components/BlogList'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { getBlogPosts, toBlogCard } from '@/lib/blog-posts'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Skin care blog: guides, myths and news',
  description: 'Simple skin care guides, common myths checked, and skin news from around the world, from MedGlow Pharmacy in Dadhikot, Bhaktapur.',
  path: '/blog',
})

export default async function BlogPage() {
  const posts = (await getBlogPosts()).map(toBlogCard)
  return (
    <SiteShell>
      <div className="wrap py-8 sm:py-12">
        <PageHead name="Blog" path="/blog" title="Learn about your skin" text="Simple guides, common myths checked, and skin news from around the world." />
        <div className="mt-8"><BlogList posts={posts} /></div>
      </div>
    </SiteShell>
  )
}
