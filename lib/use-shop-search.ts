'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { plain, searchShop, type SearchIndex } from '@/lib/shop-search'

/** The products for a search. Nepali words are looked up only when somebody uses them, so other visitors do not load the word list. */
export function useShopSearch<T>(index: SearchIndex<T>, query: string) {
  const [translated, setTranslated] = useState({ from: '', to: '' })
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
  return result
}

type Found<T> = { product: T; score: number }
type Listed = { inStock: boolean; image: string }

/** Best match first. When two fit equally well: in stock first, then the one with a photo. */
export const bestFirst = <T extends Listed>(a: Found<T>, b: Found<T>) => b.score - a.score || Number(b.product.inStock) - Number(a.product.inStock) || Number(Boolean(b.product.image)) - Number(Boolean(a.product.image))
