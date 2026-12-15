export type ProductCategory = 'skincare' | 'baby-care' | 'wellness' | 'personal-care'

export type Product = {
  id: string
  slug: string
  name: string
  brand: string
  category: ProductCategory
  description: string
  image: string
  price: number | null
  compareAtPrice?: number | null
  inStock: boolean
  featured?: boolean
  tags?: string[]
}

export function formatNPR(price: number | null) {
  return price === null ? 'Ask for price' : new Intl.NumberFormat('en-NP', { style: 'currency', currency: 'NPR', maximumFractionDigits: 0 }).format(price)
}
