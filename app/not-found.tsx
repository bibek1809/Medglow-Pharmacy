import type { Metadata } from 'next'
import Link from '@/components/AppLink'
import SiteShell, { SearchForm } from '@/components/SiteShell'

export const metadata: Metadata = { title: 'Page not found', robots: { index: false, follow: true } }

export default function NotFound() {
  return (
    <SiteShell>
      <div className="wrap max-w-xl py-20 text-center">
        <h1 className="display">We could not find that page</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">The product may have been removed or the address may be wrong. Search for it below.</p>
        <SearchForm id="not-found-search" className="mt-8 text-left" />
        <div className="mt-6 flex flex-wrap justify-center gap-3"><Link href="/shop" className="btn btn-primary">See all products</Link><Link href="/" className="btn btn-outline">Go to home</Link></div>
      </div>
    </SiteShell>
  )
}
