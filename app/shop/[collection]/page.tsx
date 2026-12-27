import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import CollectionPage from '@/components/CollectionPage'
import { getCollections } from '@/lib/collections'
import { getProducts } from '@/lib/products'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 604800 // a week, see lib/page-life.ts

type Props = { params: Promise<{ collection: string }> }

async function find(params: Props['params']) {
  const { collection } = await params
  const collections = getCollections(await getProducts())
  return { collections, current: collections.find((item) => item.slug === collection) }
}

export async function generateStaticParams() {
  return getCollections(await getProducts()).map((item) => ({ collection: item.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { current } = await find(params)
  return current ? pageMetadata({ title: current.title, description: current.description, path: current.path }) : { title: 'Page not found', robots: { index: false } }
}

export default async function ShopCollectionPage({ params }: Props) {
  const { collections, current } = await find(params)
  if (!current) notFound()
  const baby = current.products[0]?.department === 'baby-care'
  // Only suggest types from the same department, e.g. baby oil next to baby bath.
  const related = collections.filter((item) => item.slug !== current.slug && !['skin-care', 'baby-care'].includes(item.slug) && (item.products[0]?.department === 'baby-care') === baby).slice(0, 8)
  return <CollectionPage name={current.name} intro={current.intro} path={current.path} products={current.products} parent={{ name: 'Shop', path: '/shop' }} related={related} />
}
