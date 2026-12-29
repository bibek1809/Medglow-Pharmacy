import type { PackDetails, SavedDetails } from '@/lib/pack-details'

export type ProductDepartment = 'skincare' | 'hair-care' | 'baby-care'

export type Product = {
  id: string
  externalId?: string
  slug: string
  name: string
  brand: string
  department: ProductDepartment
  category: string
  keyIngredients: string
  size: string
  description: string
  howToUse: string
  image: string
  imageSource?: string
  price: number | null
  /** The normal price, only while a festival offer makes "price" lower. */
  oldPrice?: number
  currency: string
  inStock: boolean
  posCodes: string
  featured?: boolean
  /** Maker, distributor, expiry date and more, from the pack. */
  details?: PackDetails
}

/** "photo" is the picture that customers see. "image" is only the address saved in the database, which can be empty. */
export type AdminProduct = Omit<Product, 'details'> & { photo: string; details?: SavedDetails }

/** The small part of a product that cards, the cart and the shop filters need. Keeps pages light. */
export type CardProduct = Pick<Product, 'id' | 'slug' | 'name' | 'brand' | 'department' | 'category' | 'size' | 'image' | 'price' | 'oldPrice' | 'currency' | 'inStock'> & { search: string }

// Words customers search for that are only written in the description.
const SEARCH_WORDS = ['acne', 'pimple', 'oily', 'dry', 'sensitive', 'pigmentation', 'dark spot', 'brighten', 'glow', 'hydrat', 'soothing', 'ageing', 'aging', 'dandruff', 'rash', 'tan', 'pores', 'barrier']

export function toCard(product: Product): CardProduct {
  const details = `${product.description} ${product.howToUse}`.toLowerCase()
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    brand: product.brand,
    department: product.department,
    category: product.category,
    size: product.size,
    image: product.image,
    price: product.price,
    ...(product.oldPrice ? { oldPrice: product.oldPrice } : {}),
    currency: product.currency,
    inStock: product.inStock,
    search: [...SEARCH_WORDS.filter((word) => details.includes(word)), product.keyIngredients].filter(Boolean).join(' ').toLowerCase().slice(0, 200),
  }
}

/** The small product card inside the GlowMaya chat. */
export function chatCard(product: Product) {
  return { slug: product.slug, name: product.name, price: formatNPR(product.price, product.currency), image: product.image, inStock: product.inStock }
}

export function canOrder(product: Pick<Product, 'inStock' | 'price'>) {
  return product.inStock && product.price !== null
}

export function departmentLabel(department: ProductDepartment) {
  return department === 'baby-care' ? 'Baby care' : department === 'hair-care' ? 'Hair care' : 'Skin care'
}

export function formatNPR(price: number | null, currency = 'NPR') {
  if (price === null) return 'Ask for price'
  const amount = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(price)
  return currency === 'NPR' ? `Rs. ${amount}` : `${currency} ${amount}`
}
