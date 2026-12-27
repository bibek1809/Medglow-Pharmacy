import { Play } from 'lucide-react'
import { TikTokIcon } from '@/components/BrandIcons'
import SiteShell, { PageHead } from '@/components/SiteShell'
import { canOrder } from '@/lib/product-types'
import { getProducts } from '@/lib/products'
import { pageMetadata } from '@/lib/seo'
import { siteConfig } from '@/lib/site-config'
import { REELS } from '@/lib/videos'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Skin care videos on TikTok',
  description: 'Watch the most popular MedGlow Pharmacy skin care videos on TikTok: serums for dark spots, oily skin and simple first routines.',
  path: '/videos',
})

export default async function VideosPage() {
  const products = (await getProducts()).filter((product) => product.image)
  const photoOf = (find: RegExp) => (products.find((product) => canOrder(product) && find.test(product.name)) || products.find((product) => find.test(product.name)))?.image
  return (
    <SiteShell>
      <div className="wrap py-8 sm:py-12">
        <PageHead name="Videos" path="/videos" title="Over 2 million views on TikTok" text="These are the videos people watch most. Each one opens on TikTok." />
        <ul className="mt-10 grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {REELS.map((reel) => {
            const image = photoOf(reel.find)
            return (
              <li key={reel.id}>
                <a href={`${siteConfig.tiktok}/video/${reel.id}`} target="_blank" rel="noopener noreferrer" className="group flex h-full flex-col rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary">
                  <span className="flex items-center justify-between text-sm text-muted-foreground">{reel.note}<TikTokIcon className="size-5" /></span>
                  <span className="my-6 flex h-36 items-center justify-center">{image ? <img src={image} alt="" width={160} height={160} loading="lazy" className="h-full w-auto max-w-full object-contain" /> : <span className="flex size-20 items-center justify-center rounded-full bg-secondary text-primary"><Play className="size-8 fill-current" aria-hidden="true" /></span>}</span>
                  <span className="mt-auto font-display font-semibold leading-snug tracking-[-0.01em]">{reel.title}</span>
                  <span className="mt-3 flex items-center gap-2 text-sm font-semibold text-primary group-hover:underline"><Play className="size-4 fill-current" aria-hidden="true" />Watch on TikTok</span>
                </a>
              </li>
            )
          })}
        </ul>
        <a href={siteConfig.tiktok} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-8"><TikTokIcon className="size-4" />Follow {siteConfig.tiktokHandle}</a>
      </div>
    </SiteShell>
  )
}
