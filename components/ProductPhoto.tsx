'use client'

import { useEffect, useRef, useState } from 'react'
import ProductCardArt from '@/components/ProductCardArt'
import type { Product } from '@/lib/product-types'

type Props = { product: Pick<Product, 'department' | 'category' | 'name' | 'brand' | 'image'>; alt: string; size: number; large?: boolean; eager?: boolean; className: string }

/** The product photo. With no photo, or when the file is gone from the store, the drawn pack is shown, never a broken picture. */
export default function ProductPhoto({ product, alt, size, large = false, eager = false, className }: Props) {
  const photo = useRef<HTMLImageElement>(null)
  const [broken, setBroken] = useState('')
  // The picture can fail before the page is ready to notice it.
  useEffect(() => {
    if (photo.current?.complete && !photo.current.naturalWidth) setBroken(product.image)
  }, [product.image])
  if (!product.image || broken === product.image) return <ProductCardArt product={product} large={large} />
  return <img ref={photo} src={product.image} alt={alt} width={size} height={size} loading={large || eager ? 'eager' : 'lazy'} fetchPriority={large ? 'high' : undefined} decoding="async" onError={() => setBroken(product.image)} className={className} />
}
