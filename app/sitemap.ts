import type { MetadataRoute } from 'next'
import { getBrandCollections, getCollections } from '@/lib/collections'
import { getProducts } from '@/lib/products'
import { siteConfig } from '@/lib/site-config'

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const products = await getProducts()
  const page = (path: string, images?: string[]) => ({ url: `${siteConfig.url}${path}`, ...(images?.length ? { images } : {}) })
  return [
    page(''),
    page('/shop'),
    page('/brands'),
    ...getCollections(products).map((item) => page(item.path)),
    ...getBrandCollections(products).map((item) => page(item.path)),
    ...products.map((product) => page(`/products/${product.slug}`, product.image ? [new URL(product.image, siteConfig.url).toString().replace(/&/g, '&amp;')] : undefined)),
    ...['/camps', '/routine', '/services', '/videos', '/how-to-order', '/contact', '/career'].map((path) => page(path)),
    page('/terms'),
    page('/privacy-policy'),
  ]
}
