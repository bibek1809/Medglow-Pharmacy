import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import CollectionPage from '@/components/CollectionPage'
import { getBrandCollections } from '@/lib/collections'
import { getProducts } from '@/lib/products'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 300

type Props = { params: Promise<{ brand: string }> }

async function find(params: Props['params']) {
  const { brand } = await params
  return getBrandCollections(await getProducts()).find((item) => item.slug === brand)
}

export async function generateStaticParams() {
  return getBrandCollections(await getProducts()).map((item) => ({ brand: item.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const brand = await find(params)
  return brand ? pageMetadata({ title: brand.title, description: brand.description, path: brand.path }) : { title: 'Page not found', robots: { index: false } }
}

export default async function BrandPage({ params }: Props) {
  const brand = await find(params)
  if (!brand) notFound()
  return <CollectionPage name={brand.name} intro={brand.intro} path={brand.path} products={brand.products} parent={{ name: 'Brands', path: '/brands' }} />
}
