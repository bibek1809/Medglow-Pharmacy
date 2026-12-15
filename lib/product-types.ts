export type ProductDepartment = 'skincare' | 'baby-care'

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
  currency: string
  inStock: boolean
  posCodes: string
  featured?: boolean
}

export function formatNPR(price: number | null, currency = 'NPR') {
  if (price === null) return 'Ask for price'
  try {
    return new Intl.NumberFormat('en-NP', { style: 'currency', currency, maximumFractionDigits: 0 }).format(price)
  } catch {
    return `${currency} ${new Intl.NumberFormat('en-NP', { maximumFractionDigits: 0 }).format(price)}`
  }
}
