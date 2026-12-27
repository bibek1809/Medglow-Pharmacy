import CollectionPage from '@/components/CollectionPage'
import { getCollections } from '@/lib/collections'
import { getProducts } from '@/lib/products'
import { pageMetadata } from '@/lib/seo'

export const revalidate = 604800 // a week, see lib/page-life.ts

export const metadata = pageMetadata({
  title: 'Shop skin care, hair care and baby care in Nepal',
  description: 'Sunscreen, face wash, moisturiser, toner, serum, lip care, shampoo and baby care with prices in Nepali rupees. Order on WhatsApp from MedGlow Pharmacy in Dadhikot, Bhaktapur.',
  path: '/shop',
})

export default async function ShopPage() {
  const products = await getProducts()
  return <CollectionPage name="Shop all products" intro="Add what you need to the cart and send the order on WhatsApp. Our team confirms stock, delivery and payment with you." path="/shop" products={products} related={getCollections(products).filter((item) => item.products.length > 4)} listAll={false} />
}
