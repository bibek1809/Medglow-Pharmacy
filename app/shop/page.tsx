import type { Metadata } from 'next'
import ShopCatalogue from '@/components/ShopCatalogue'
import { getProducts } from '@/lib/products'
import { siteConfig } from '@/lib/site-config'

export const metadata: Metadata = {
  title: 'Shop Skincare, Baby Care & Wellness | MedGlow Pharmacy',
  description: 'Explore MedGlow Pharmacy’s skincare, baby care and wellness catalogue in Dadhikot, Nepal. Confirm availability and order through WhatsApp.',
  alternates: { canonical: `${siteConfig.url}/shop` },
}

export default async function ShopPage({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const [catalogue, params] = await Promise.all([getProducts(), searchParams])
  const brand = catalogue.some((product) => product.brand === params.brand) ? params.brand : 'all'
  return <ShopCatalogue products={catalogue.map((product) => ({ ...product, posCodes: '' }))} initialBrand={brand} />
}
