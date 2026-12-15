'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import type { Product, ProductCategory } from '@/lib/product-types'
import { formatNPR } from '@/lib/product-types'
import { siteConfig } from '@/lib/site-config'

const categories: { value: ProductCategory | 'all'; label: string }[] = [
  { value: 'all', label: 'All products' },
  { value: 'skincare', label: 'Skincare' },
  { value: 'baby-care', label: 'Baby care' },
  { value: 'wellness', label: 'Wellness' },
  { value: 'personal-care', label: 'Personal care' },
]

function makeWhatsAppLink(products: Product[], quantities: Record<string, number>) {
  const text = `Namaste MedGlow Pharmacy, I would like to order:\n${products.map((item) => `• ${item.name} × ${quantities[item.id]} — ${formatNPR(item.price)}`).join('\n')}\nPlease confirm availability and delivery.`
  return `${siteConfig.whatsapp}?text=${encodeURIComponent(text)}`
}

export default function ShopCatalogue({ products, initialBrand = 'all' }: { products: Product[]; initialBrand?: string }) {
  const [category, setCategory] = useState<ProductCategory | 'all'>('all')
  const [brand, setBrand] = useState(initialBrand)
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})
  const brands = useMemo(() => [...new Set(products.map((product) => product.brand))].sort(), [products])
  const filtered = products.filter((product) =>
    (category === 'all' || product.category === category) &&
    (brand === 'all' || product.brand === brand) &&
    `${product.name} ${product.brand} ${product.description} ${(product.tags || []).join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const cartItems = products.filter((product) => (cart[product.id] || 0) > 0)

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <Link href="/" className="font-semibold tracking-tight">MedGlow <span className="text-primary">Pharmacy</span></Link>
          <nav aria-label="Main navigation" className="flex items-center gap-4 text-sm">
            <Link href="/" className="text-muted-foreground hover:text-foreground">Home</Link>
            <Link href="/shop" aria-current="page" className="font-semibold">Shop</Link>
            <a href={siteConfig.whatsapp} className="font-semibold text-primary">WhatsApp</a>
          </nav>
        </div>
      </header>
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Thoughtfully selected</p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Your everyday care, in one place.</h1>
            <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">Browse our skincare, baby care and wellness range. Confirm stock and delivery with our pharmacy team before placing an order.</p>
          </div>
          <div className="w-full max-w-sm">
            <label htmlFor="product-search" className="sr-only">Search products</label>
            <input id="product-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search products or brands" className="w-full rounded-xl border border-border bg-card px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
        </div>
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" aria-label="Filter by category">
            {categories.map((item) => <button key={item.value} type="button" onClick={() => setCategory(item.value)} aria-pressed={category === item.value} className={`rounded-full border px-4 py-2 text-sm transition ${category === item.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground'}`}>{item.label}</button>)}
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">Brand <select value={brand} onChange={(event) => setBrand(event.target.value)} className="rounded-lg border border-border bg-card px-3 py-2 text-foreground"><option value="all">All brands</option>{brands.map((name) => <option key={name}>{name}</option>)}</select></label>
        </div>
        {filtered.length ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">{filtered.map((product) => <article key={product.id} className="overflow-hidden rounded-2xl border border-border bg-card">
          <Link href={`/products/${product.slug}`} className="group block">
            <div className="aspect-square overflow-hidden bg-muted"><img src={product.image || '/placeholder.jpg'} alt={product.name} loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-[1.03]" /></div>
            <div className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{product.brand}</p><h2 className="mt-1 line-clamp-2 min-h-10 font-semibold leading-snug">{product.name}</h2><p className="mt-3 text-sm font-semibold">{formatNPR(product.price)}</p><p className="mt-1 text-xs text-muted-foreground">{product.inStock ? 'Availability to be confirmed' : 'Currently unavailable'}</p></div>
          </Link>
          <div className="flex items-center gap-2 px-4 pb-4"><button type="button" aria-label={`Add ${product.name} to order`} disabled={!product.inStock} onClick={() => setCart((value) => ({ ...value, [product.id]: (value[product.id] || 0) + 1 }))} className="flex-1 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">Add to order</button><Link href={`/products/${product.slug}`} className="rounded-lg border border-border px-3 py-2 text-sm">Details</Link></div>
        </article>)}</div> : <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center"><h2 className="text-xl font-semibold">{products.length ? 'No products match those filters' : 'Our catalogue is being refreshed'}</h2><p className="mt-2 text-sm text-muted-foreground">{products.length ? 'Try another search or category.' : 'Please message us on WhatsApp for current product availability.'}</p><a className="mt-5 inline-flex rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground" href={siteConfig.whatsapp}>Ask the pharmacy team</a></div>}
      </section>
      {cartItems.length > 0 && <aside className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 p-4 shadow-xl backdrop-blur" aria-label="Order summary"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4"><p className="text-sm font-medium">Order list <span className="text-muted-foreground">· {Object.values(cart).reduce((total, count) => total + count, 0)} items</span></p><a target="_blank" rel="noreferrer" href={makeWhatsAppLink(cartItems, cart)} className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground">Continue on WhatsApp</a></div></aside>}
      <footer className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground">Orders are confirmed by MedGlow Pharmacy. Prescription medicines are not available for online ordering. <Link href="/terms" className="underline underline-offset-4">Terms</Link> · <Link href="/privacy-policy" className="underline underline-offset-4">Privacy</Link></footer>
    </main>
  )
}
