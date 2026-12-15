import type { Metadata } from 'next'
import FeaturedProducts from '@/components/FeaturedProducts'
import HomePageClient from '@/components/HomePageClient'
import { getProducts } from '@/lib/products'
import { siteConfig } from '@/lib/site-config'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'MedGlow Pharmacy | Premium Skincare, Baby Care & Wellness in Dadhikot',
  description: 'Explore authentic skincare, baby care and wellness essentials at MedGlow Pharmacy in Dadhikot, Nepal. Get trusted guidance and enquire about products on WhatsApp.',
  alternates: { canonical: siteConfig.url },
}

export default async function HomePage() {
  const catalogue = await getProducts()
  const featured = catalogue.filter((product) => product.featured)
  return <HomePageClient featuredProducts={<FeaturedProducts products={featured.length ? featured : catalogue} />} />
}
