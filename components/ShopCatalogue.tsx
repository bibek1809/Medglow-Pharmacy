'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import CheckoutDrawer from '@/components/CheckoutDrawer'
import ProductCardArt from '@/components/ProductCardArt'
import type { Product, ProductDepartment } from '@/lib/product-types'
import { formatNPR } from '@/lib/product-types'
import { siteConfig } from '@/lib/site-config'

const departments: { value: ProductDepartment | 'all'; label: string }[] = [
  { value: 'all', label: 'All products' },
  { value: 'skincare', label: 'Skin care' },
  { value: 'baby-care', label: 'Baby care' },
]

function makeWhatsAppLink(products: Product[], quantities: Record<string, number>) {
  const text = `Namaste MedGlow Pharmacy, I would like to order:\n${products.map((item) => `• ${item.name} × ${quantities[item.id]} — ${formatNPR(item.price, item.currency)}`).join('\n')}\nPlease confirm availability and delivery.`
  return `${siteConfig.whatsapp}?text=${encodeURIComponent(text)}`
}

function departmentLabel(department: ProductDepartment) {
  return department === 'baby-care' ? 'Baby care' : 'Skin care'
}

export default function ShopCatalogue({ products, initialBrand = 'all' }: { products: Product[]; initialBrand?: string }) {
  const [department, setDepartment] = useState<ProductDepartment | 'all'>('all')
  const [subcategory, setSubcategory] = useState('all')
  const [brand, setBrand] = useState(initialBrand)
  const [query, setQuery] = useState('')
  const [cart, setCart] = useState<Record<string, number>>({})
  const [visibleCount, setVisibleCount] = useState(24)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [cartLoaded, setCartLoaded] = useState(false)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('medglow-cart') || '{}')
      if (saved && typeof saved === 'object') setCart(Object.fromEntries(Object.entries(saved).filter(([, count]) => typeof count === 'number' && count > 0)) as Record<string, number>)
    } catch {}
    const params = new URLSearchParams(window.location.search)
    const q = params.get('q')
    if (q) setQuery(q)
    const dept = params.get('dept')
    if (dept === 'skincare' || dept === 'baby-care') setDepartment(dept)
    setCartLoaded(true)
  }, [])

  useEffect(() => {
    if (cartLoaded) localStorage.setItem('medglow-cart', JSON.stringify(cart))
  }, [cart, cartLoaded])

  const setQuantity = (id: string, quantity: number) => setCart((value) => {
    const next = { ...value }
    if (quantity <= 0) delete next[id]
    else next[id] = quantity
    return next
  })
  const brands = useMemo(() => [...new Set(products.map((product) => product.brand.trim()).filter(Boolean))].sort(), [products])
  const subcategories = useMemo(() => [...new Set(products.filter((product) => department === 'all' || product.department === department).map((product) => product.category).filter(Boolean))].sort(), [products, department])
  const filtered = products.filter((product) =>
    (department === 'all' || product.department === department) &&
    (subcategory === 'all' || product.category === subcategory) &&
    (brand === 'all' || (brand === 'unbranded' ? !product.brand : product.brand === brand)) &&
    `${product.name} ${product.brand} ${product.department} ${product.category} ${product.description} ${product.keyIngredients}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const visibleProducts = filtered.slice(0, visibleCount)
  const cartItems = products.filter((product) => (cart[product.id] || 0) > 0)
  const cartCount = Object.values(cart).reduce((total, count) => total + count, 0)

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
            <p className="mt-4 max-w-xl leading-relaxed text-muted-foreground">Explore our skincare and baby care essentials. Confirm stock and delivery with our pharmacy team before ordering.</p>
          </div>
          <div className="w-full max-w-sm">
            <label htmlFor="product-search" className="sr-only">Search products</label>
            <input id="product-search" value={query} onChange={(event) => { setQuery(event.target.value); setVisibleCount(24) }} placeholder="Search products or brands" className="w-full rounded-xl border border-border bg-card px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>
        </div>
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2" aria-label="Filter by department">
            {departments.map((item) => <button key={item.value} type="button" onClick={() => { setDepartment(item.value); setSubcategory('all'); setVisibleCount(24) }} aria-pressed={department === item.value} className={`rounded-full border px-4 py-2 text-sm transition ${department === item.value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground'}`}>{item.label}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <label className="flex items-center gap-2">Category <select value={subcategory} onChange={(event) => { setSubcategory(event.target.value); setVisibleCount(24) }} className="max-w-48 rounded-lg border border-border bg-card px-3 py-2 text-foreground"><option value="all">All categories</option>{subcategories.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>
            <label className="flex items-center gap-2">Brand <select value={brand} onChange={(event) => { setBrand(event.target.value); setVisibleCount(24) }} className="max-w-40 rounded-lg border border-border bg-card px-3 py-2 text-foreground"><option value="all">All brands</option>{brands.map((name) => <option key={name} value={name}>{name}</option>)}{products.some((product) => !product.brand) && <option value="unbranded">Other products</option>}</select></label>
          </div>
        </div>
        <p className="mb-4 text-sm text-muted-foreground" aria-live="polite">Showing {visibleProducts.length} of {filtered.length} matching products · {products.length} total</p>
        {filtered.length ? <><div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">{visibleProducts.map((product) => <article key={product.id} className="overflow-hidden rounded-2xl border border-border bg-card">
          <Link href={`/products/${product.slug}`} className="group block">
            <div className="flex aspect-square items-center justify-center overflow-hidden bg-muted">{product.image ? <img src={product.image} alt={product.name} loading="lazy" className="size-full bg-white object-contain transition duration-300 group-hover:scale-[1.03]" /> : <ProductCardArt product={product} />}</div>
            <div className="p-4"><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{product.brand || 'MedGlow selection'}</p><h2 className="mt-1 line-clamp-2 min-h-10 font-semibold leading-snug">{product.name}</h2><p className="mt-3 text-sm font-semibold">{formatNPR(product.price, product.currency)}</p><p className="mt-1 text-xs text-muted-foreground">{product.inStock ? 'Confirm stock on WhatsApp' : 'Currently unavailable'}</p><p className="mt-1 text-xs text-muted-foreground">{product.size}</p></div>
          </Link>
          <div className="flex items-center gap-2 px-4 pb-4"><button type="button" aria-label={`Add ${product.name} to order`} disabled={!product.inStock || product.price === null} onClick={() => setCart((value) => ({ ...value, [product.id]: (value[product.id] || 0) + 1 }))} className="flex-1 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"><span className="sm:hidden">Add</span><span className="hidden sm:inline">Add to order</span></button><Link href={`/products/${product.slug}`} className="rounded-lg border border-border px-3 py-2 text-sm">Details</Link></div>
        </article>)}</div>{visibleProducts.length < filtered.length && <div className="mt-10 text-center"><button type="button" onClick={() => setVisibleCount((count) => Math.min(count + 24, filtered.length))} className="rounded-lg border border-border bg-card px-5 py-3 text-sm font-semibold hover:bg-muted">Show more products</button></div>}</> : <div className="rounded-2xl border border-dashed border-border px-6 py-16 text-center"><h2 className="text-xl font-semibold">No products match those filters</h2><p className="mt-2 text-sm text-muted-foreground">Try another search, brand, or category.</p></div>}
      </section>
      {cartItems.length > 0 && <aside className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 p-4 shadow-xl backdrop-blur" aria-label="Order summary"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 pl-16 pr-24"><p className="text-sm font-medium"><span className="sm:hidden">{cartCount} item{cartCount === 1 ? '' : 's'}</span><span className="hidden sm:inline">Order list · {cartCount} item{cartCount === 1 ? '' : 's'}</span></p><div className="flex items-center gap-2"><a target="_blank" rel="noreferrer" href={makeWhatsAppLink(cartItems, cart)} className="hidden rounded-lg border border-border px-4 py-3 text-sm font-semibold sm:inline-flex">Ask on WhatsApp</a><button type="button" onClick={() => setCheckoutOpen(true)} className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground">Checkout</button></div></div></aside>}
      {checkoutOpen && <CheckoutDrawer items={cartItems} quantities={cart} onQuantity={setQuantity} onClose={() => setCheckoutOpen(false)} onOrdered={() => setCart({})} />}
      <footer className="border-t border-border px-4 py-8 text-center text-sm text-muted-foreground">Orders are confirmed by MedGlow Pharmacy. Prescription medicines are not available for online ordering. <Link href="/terms" className="underline underline-offset-4">Terms</Link> · <Link href="/privacy-policy" className="underline underline-offset-4">Privacy</Link> · <Link href="/track" className="underline underline-offset-4">Track order</Link><p className="mt-2 text-xs">Some product photos: Open Beauty Facts contributors, CC BY-SA 3.0.</p></footer>
    </main>
  )
}
