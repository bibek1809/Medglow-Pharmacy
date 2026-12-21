'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import ProductCard from '@/components/ProductCard'
import type { CardProduct, ProductDepartment } from '@/lib/product-types'
import { buildSearchIndex, plain, searchShop } from '@/lib/shop-search'

const PAGE_SIZE = 24
const DEPARTMENTS: { value: ProductDepartment | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'skincare', label: 'Skin care' },
  { value: 'hair-care', label: 'Hair care' },
  { value: 'baby-care', label: 'Baby care' },
]
const SORTS: Record<string, { label: string; compare: (a: CardProduct, b: CardProduct) => number }> = {
  best: { label: 'Best match', compare: () => 0 },
  low: { label: 'Price: low to high', compare: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || 0 },
  high: { label: 'Price: high to low', compare: (a, b) => (b.price ?? -1) - (a.price ?? -1) },
  name: { label: 'Name: A to Z', compare: (a, b) => a.name.localeCompare(b.name) },
}

const options = (values: string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b))

/** Search, filters and the product grid. The page around it supplies the heading. */
export default function ShopCatalogue({ products }: { products: CardProduct[] }) {
  const [department, setDepartment] = useState<ProductDepartment | 'all'>('all')
  const [category, setCategory] = useState('')
  const [brand, setBrand] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('best')
  const [visible, setVisible] = useState(PAGE_SIZE)

  // Links such as /shop?q=acne and /shop?brand=CeraVe fill in the filters. So does the Back button, before the page is drawn.
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setQuery((params.get('q') || '').slice(0, 80))
    const wantedBrand = params.get('brand')
    if (wantedBrand && products.some((product) => product.brand === wantedBrand)) setBrand(wantedBrand)
    const wantedType = params.get('type')
    if (wantedType && products.some((product) => product.category === wantedType)) setCategory(wantedType)
    const dept = params.get('dept')
    if (dept === 'skincare' || dept === 'hair-care' || dept === 'baby-care') setDepartment(dept)
    const wantedSort = params.get('sort')
    if (wantedSort && Object.hasOwn(SORTS, wantedSort)) setSort(wantedSort)
    const count = Math.floor(Number(params.get('show')))
    if (count > PAGE_SIZE) setVisible(Math.min(count, 1000))
    setReady(true)
  }, [products])
  // The address keeps the search, so a customer who looks at a product and goes back finds the same list.
  useEffect(() => {
    if (!ready) return
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href)
      const values = { q: query.trim(), dept: department === 'all' ? '' : department, type: category, brand, sort: sort === 'best' ? '' : sort, show: visible > PAGE_SIZE ? String(visible) : '' }
      for (const [key, value] of Object.entries(values)) if (value) url.searchParams.set(key, value); else url.searchParams.delete(key)
      if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [ready, query, department, category, brand, sort, visible])
  /** Another choice starts at the top of its own list. */
  const change = (apply: () => void) => { apply(); setVisible(PAGE_SIZE) }

  // Nepali words are looked up only when somebody uses them, so other visitors do not load the word list.
  const [translated, setTranslated] = useState({ from: '', to: '' })
  const index = useMemo(() => buildSearchIndex(products), [products])
  const hasBoth = useMemo(() => new Set(products.map((product) => product.department)).size > 1, [products])
  const categories = useMemo(() => options(products.filter((product) => department === 'all' || product.department === department).map((product) => product.category)), [products, department])
  const brands = useMemo(() => options(products.map((product) => product.brand)), [products])

  const direct = useMemo(() => searchShop(index, query), [index, query])
  const inNepali = translated.from === query && translated.to ? translated.to : ''
  const result = useMemo(() => (inNepali ? searchShop(index, inNepali) : direct), [index, inNepali, direct])
  const unsure = direct.close || !direct.found.length || Boolean(direct.corrected)
  const asked = useRef('')
  useEffect(() => {
    asked.current = query
    if (!unsure || !query.trim()) return
    const timer = window.setTimeout(() => {
      import('@/lib/nepali-words').then(({ inEnglish }) => {
        const english = inEnglish(query)
        if (asked.current === query && plain(english) !== plain(query)) setTranslated({ from: query, to: english })
      }).catch(() => { /* the search still works in English */ })
    }, 200)
    return () => window.clearTimeout(timer)
  }, [query, unsure])

  const filtered = useMemo(() => result.found
    .filter(({ product }) => (department === 'all' || product.department === department) && (!category || product.category === category) && (!brand || product.brand === brand))
    .sort((a, b) => SORTS[sort].compare(a.product, b.product) || b.score - a.score || Number(b.product.inStock) - Number(a.product.inStock) || Number(Boolean(b.product.image)) - Number(Boolean(a.product.image)))
    .map(({ product }) => product), [result, department, category, brand, sort])
  const hint = !filtered.length || !query.trim() ? '' : result.close ? `No product fits all of “${query.trim()}”. These come closest.` : result.corrected ? `Showing products for “${result.corrected}”.` : ''

  const changed = department !== 'all' || category || brand || query
  const reset = () => change(() => { setDepartment('all'); setCategory(''); setBrand(''); setQuery('') })
  const select = 'field mt-0 w-auto min-w-0 flex-1 rounded-full py-2 sm:max-w-48 sm:flex-none'

  return (
    <div>
      <div className="flex flex-col gap-3">
        <div className="relative">
          <label htmlFor="product-search" className="sr-only">Search these products</label>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input id="product-search" type="search" value={query} maxLength={80} onChange={(event) => change(() => setQuery(event.target.value))} placeholder="Search by product, brand or ingredient" className="field mt-0 rounded-full py-3 pl-11" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasBoth && <div role="group" aria-label="Department" className="flex w-full gap-2 sm:w-auto">{DEPARTMENTS.map((item) => <button key={item.value} type="button" aria-pressed={department === item.value} onClick={() => change(() => { setDepartment(item.value); setCategory('') })} className="chip">{item.label}</button>)}</div>}
          {categories.length > 1 && <select aria-label="Product type" value={category} onChange={(event) => change(() => setCategory(event.target.value))} className={select}><option value="">All types</option>{categories.map((name) => <option key={name}>{name}</option>)}</select>}
          {brands.length > 1 && <select aria-label="Brand" value={brand} onChange={(event) => change(() => setBrand(event.target.value))} className={select}><option value="">All brands</option>{brands.map((name) => <option key={name}>{name}</option>)}</select>}
          <select aria-label="Sort by" value={sort} onChange={(event) => change(() => setSort(event.target.value))} className={`${select} sm:ml-auto`}>{Object.entries(SORTS).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}</select>
        </div>
      </div>
      <p className="mt-5 flex flex-wrap items-center gap-x-4 text-sm text-muted-foreground"><span aria-live="polite">{filtered.length} product{filtered.length === 1 ? '' : 's'}</span>{changed && <button type="button" onClick={reset} className="text-link">Clear filters</button>}</p>
      {hint && <p role="status" className="note-ok mt-3">{hint}</p>}
      {filtered.length ? (
        <>
          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">{filtered.slice(0, visible).map((product, position) => <li key={product.id}><ProductCard product={product} eager={position < 4} /></li>)}</ul>
          {visible < filtered.length && <div className="mt-10 text-center"><button type="button" onClick={() => setVisible((count) => count + PAGE_SIZE)} className="btn btn-outline px-8">Show more products</button></div>}
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-dashed border-input px-6 py-16 text-center"><h2 className="text-xl font-semibold">No products found</h2><p className="mt-2 text-muted-foreground">Try a shorter word, or ask us on WhatsApp. We may have it in the store.</p><button type="button" onClick={reset} className="btn btn-primary mt-5">Show all products</button></div>
      )}
    </div>
  )
}
