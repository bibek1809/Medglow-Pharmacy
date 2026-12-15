import type { Metadata } from 'next'
import InStockProducts from '@/components/InStockProducts'
import HomePageClient from '@/components/HomePageClient'
import { getProducts } from '@/lib/products'
import { siteConfig } from '@/lib/site-config'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'MedGlow Pharmacy | Premium Skincare, Baby Care & Wellness in Dadhikot',
  description: 'Explore authentic skincare, baby care and wellness essentials at MedGlow Pharmacy in Dadhikot, Nepal. Get trusted guidance and enquire about products on WhatsApp.',
  alternates: { canonical: siteConfig.url },
}

const HOME_PRODUCT_COUNT = 8

export default async function HomePage() {
  const inStock = (await getProducts()).filter((product) => product.inStock && product.price !== null)
  const baby = inStock.filter((product) => product.department === 'baby-care')
  const skin = inStock.filter((product) => product.department !== 'baby-care')
  // Products marked "Feature on homepage" come first, then products that have a photo.
  const rank = (product: (typeof inStock)[number]) => (product.featured ? 0 : product.image ? 1 : 2)
  const pick = (list: typeof inStock, count: number) => [...list].sort((a, b) => rank(a) - rank(b)).slice(0, count)
  const babyPick = pick(baby, HOME_PRODUCT_COUNT / 2)
  const shown = [...pick(skin, HOME_PRODUCT_COUNT - babyPick.length), ...babyPick].sort((a, b) => rank(a) - rank(b))
  return <HomePageClient inStockProducts={<InStockProducts products={shown} skinCount={skin.length} babyCount={baby.length} />} />
}
