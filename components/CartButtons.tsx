'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Check, Plus, ShoppingBag } from 'lucide-react'
import { useCart } from '@/components/CartProvider'
import { flyToCart } from '@/lib/fly-to-cart'
import { canOrder, type CardProduct } from '@/lib/product-types'

export function CartButton() {
  const { count, openCart } = useCart()
  return (
    <button type="button" data-cart-button onClick={openCart} aria-label={`Open cart, ${count} item${count === 1 ? '' : 's'}`} className="relative flex size-11 items-center justify-center rounded-full border border-border bg-card transition-colors hover:bg-secondary">
      <ShoppingBag className="size-5" aria-hidden="true" />
      {count > 0 && <span className="absolute -right-1 -top-1 flex min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold leading-5 text-accent-foreground">{count}</span>}
    </button>
  )
}

export function AddToCart({ product, large = false }: { product: CardProduct; large?: boolean }) {
  const { add } = useCart()
  const [added, setAdded] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    add(product)
    flyToCart(event.currentTarget)
    setAdded(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setAdded(false), 1500)
  }
  if (!canOrder(product)) return <button type="button" disabled className={`btn btn-outline ${large ? '' : 'btn-small w-full'}`}>Out of stock</button>
  return (
    <button type="button" onClick={onClick} aria-label={large ? undefined : `Add ${product.name} to cart`} className={`btn ${large ? 'btn-primary' : 'btn-small w-full border-primary/30 bg-secondary text-secondary-foreground hover:bg-primary hover:text-primary-foreground'}`}>
      {added ? <Check className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
      {added ? 'Added' : 'Add to cart'}
    </button>
  )
}
