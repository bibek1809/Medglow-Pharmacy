'use client'

import Link from '@/components/AppLink'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import ProductCard from '@/components/ProductCard'
import type { CardProduct } from '@/lib/product-types'

/** One line of products that slides sideways: swipe on a phone, arrows on a computer. */
export default function ProductRow({ id, title, href, total, products }: { id: string; title: string; href: string; total: number; products: CardProduct[] }) {
  const list = useRef<HTMLUListElement>(null)
  const [edge, setEdge] = useState({ start: true, end: false })

  const check = useCallback(() => {
    const row = list.current
    if (row) setEdge({ start: row.scrollLeft < 8, end: row.scrollLeft + row.clientWidth > row.scrollWidth - 8 })
  }, [])
  useEffect(() => {
    check()
    window.addEventListener('resize', check)
    return () => window.removeEventListener('resize', check)
  }, [check])

  const move = (direction: number) => {
    const row = list.current
    row?.scrollBy({ left: direction * row.clientWidth * 0.8, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  if (!products.length) return null
  const arrow = 'flex size-11 items-center justify-center rounded-full border border-border bg-card transition-colors hover:border-primary hover:text-primary disabled:cursor-default disabled:opacity-35 disabled:hover:border-border disabled:hover:text-foreground'
  return (
    <section aria-labelledby={id}>
      <div className="flex items-center justify-between gap-4">
        <h2 id={id} className="heading">{title}</h2>
        <div className="flex shrink-0 items-center gap-2">
          <Link href={href} className="text-link py-2 text-sm sm:mr-3 sm:text-base" aria-label={`See all ${total} products: ${title}`}>See all {total}</Link>
          <button type="button" onClick={() => move(-1)} disabled={edge.start} aria-label={`Earlier products: ${title}`} className={`${arrow} max-md:hidden`}><ChevronLeft className="size-5" aria-hidden="true" /></button>
          <button type="button" onClick={() => move(1)} disabled={edge.end} aria-label={`More products: ${title}`} className={`${arrow} max-md:hidden`}><ChevronRight className="size-5" aria-hidden="true" /></button>
        </div>
      </div>
      <ul ref={list} onScroll={check} className="-mx-4 mt-3 flex snap-x scroll-px-4 gap-3 overflow-x-auto overscroll-x-contain px-4 pb-6 pt-2 [scrollbar-width:none] sm:-mx-6 sm:scroll-px-6 sm:gap-5 sm:px-6">
        {products.map((product) => <li key={product.id} className="w-[44%] max-w-56 shrink-0 snap-start sm:w-56"><ProductCard product={product} /></li>)}
      </ul>
    </section>
  )
}
