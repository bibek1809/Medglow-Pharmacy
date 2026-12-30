'use client'

import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Package, Search } from 'lucide-react'
import Link from '@/components/AppLink'
import ProductPhoto from '@/components/ProductPhoto'
import { formatNPR, type CardProduct } from '@/lib/product-types'
import { buildSearchIndex } from '@/lib/shop-search'
import { bestFirst, useShopSearch } from '@/lib/use-shop-search'

const SHOWN = 7
const NONE: CardProduct[] = []

// Asked for once per visit, when somebody goes to a search box.
let list: Promise<CardProduct[]> | null = null
function loadList() {
  list ??= fetch('/api/search-list')
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error('No list'))))
    .then((data: { products?: CardProduct[] }) => (Array.isArray(data.products) ? data.products : []))
    .catch(() => { list = null; return NONE }) // the next try asks again; Enter still searches
  return list
}

/** The name, with the letters that the customer typed in bold. */
function Name({ name, query }: { name: string; query: string }) {
  const typed = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return name.split(/(\s+)/).map((word, position) => {
    const part = typed.filter((item) => word.toLowerCase().startsWith(item)).sort((a, b) => b.length - a.length)[0]
    return part ? <span key={position}><b className="font-bold">{word.slice(0, part.length)}</b>{word.slice(part.length)}</span> : word
  })
}

type Props = {
  id: string
  label: string
  placeholder: string
  className?: string
  /** The products to search in. Without them the whole shop is searched. */
  products?: CardProduct[]
  /** Only on the shop pages, where the products below follow the search. */
  value?: string
  onType?: (text: string) => void
  /** Called when a product is chosen, for example to close the menu around the box. */
  onChoose?: () => void
}

/** A search box that shows matching products while the customer types. Enter shows all results. */
export default function SearchBox({ id, label, placeholder, className = '', products, value, onType, onChoose }: Props) {
  const router = useRouter()
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [loaded, setLoaded] = useState<CardProduct[] | null>(null)

  const query = useDeferredValue(value ?? typed)
  const wanted = open && query.trim().length > 1
  const all = products || loaded || NONE
  const index = useMemo(() => buildSearchIndex(wanted ? all : NONE), [wanted, all])
  const result = useShopSearch(index, wanted ? query : '')
  // A score of 0 means that the words say nothing about a product, such as "best price".
  const found = useMemo(() => result.found.filter(({ score }) => score).sort(bestFirst).map(({ product }) => product), [result])
  const shown = found.slice(0, SHOWN)
  const visible = wanted && all.length > 0 && !(result.found.length > 0 && !found.length)

  const load = () => { if (!products && !loaded) loadList().then((items) => { if (items.length) setLoaded(items) }) }
  const close = () => { setOpen(false); setActive(-1) }
  const choose = () => {
    close()
    if (value === undefined) { setTyped(''); if (input.current) input.current.value = '' }
    onChoose?.()
  }

  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => { if (!box.current?.contains(event.target as Node)) { setOpen(false); setActive(-1) } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('focusin', outside) }
  }, [open])

  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) { load(); setOpen(true); return }
      if (!shown.length) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = active + step
      const now = next >= shown.length ? -1 : next < -1 ? shown.length - 1 : next
      setActive(now)
      document.getElementById(`${id}-${now}`)?.scrollIntoView({ block: 'nearest' })
    } else if (event.key === 'Escape' && visible) {
      event.preventDefault() // the first Escape closes only the list, not the menu or the text
      event.stopPropagation()
      close()
    } else if (event.key === 'Enter') {
      const product = visible ? shown[active] : undefined
      if (product) { event.preventDefault(); choose(); router.push(`/products/${product.slug}`) } else close()
    }
  }

  return (
    <div ref={box} className={`relative ${visible ? 'z-20' : ''} ${className}`}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input
        ref={input} id={id} name="q" type="search" maxLength={80} placeholder={placeholder} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
        role="combobox" aria-expanded={visible} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={visible && active >= 0 ? `${id}-${active}` : undefined}
        {...(value === undefined ? {} : { value })}
        onFocus={(event) => { load(); if (value === undefined) setTyped(event.currentTarget.value) }}
        onClick={() => setOpen(true)}
        onChange={(event) => { load(); if (value === undefined) setTyped(event.target.value); onType?.(event.target.value); setOpen(true); setActive(-1) }}
        onKeyDown={press}
        className="field mt-0 rounded-full py-2.5 pl-11"
      />
      {visible && (
        <div className="absolute left-0 top-full mt-2 w-full md:min-w-[26rem] flex max-h-[min(36rem,60dvh)] flex-col overflow-hidden rounded-2xl border border-border bg-card p-1.5 text-left text-foreground shadow-xl">
          {(result.close || result.corrected) && shown.length > 0 && <p className="px-3 pb-1 pt-2 text-xs text-muted-foreground">{result.corrected ? `Showing products for “${result.corrected}”` : 'These products come closest'}</p>}
          <div id={`${id}-list`} role="listbox" aria-label="Products" className="min-h-0 overflow-y-auto overscroll-contain">
            {shown.map((product, position) => (
              <Link key={product.id} id={`${id}-${position}`} role="option" aria-selected={position === active} tabIndex={-1} href={`/products/${product.slug}`} onClick={(event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey) choose() }} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-secondary ${position === active ? 'bg-secondary' : ''}`}>
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white" aria-hidden="true">{product.image ? <ProductPhoto product={product} alt="" size={48} className="size-full object-contain" /> : <Package className="size-6 text-muted-foreground/60" />}</span>
                <span className="min-w-0 flex-1"><span className="line-clamp-2 text-sm font-medium leading-snug"><Name name={product.name} query={query} /></span><span className="block truncate text-xs text-muted-foreground">{[product.brand, product.inStock ? product.category : 'Out of stock'].filter(Boolean).join(' · ')}</span></span>
                <span className="shrink-0 text-sm font-semibold">{formatNPR(product.price, product.currency)}</span>
              </Link>
            ))}
          </div>
          {!shown.length && <p role="status" className="px-3 py-3 text-sm text-muted-foreground">No product found. Try a shorter word, or ask us on WhatsApp.</p>}
          {found.length > shown.length && <button type={value === undefined ? 'submit' : 'button'} onClick={value === undefined ? undefined : close} className="mt-1 block w-full shrink-0 rounded-xl border-t border-border px-3 py-3 text-left text-sm font-semibold text-primary hover:bg-secondary">See all {found.length} products</button>}
        </div>
      )}
    </div>
  )
}
