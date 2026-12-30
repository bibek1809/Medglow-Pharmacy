// The search on the shop pages. It runs in the browser, so it knows only the small product cards.
// It forgives spelling mistakes, knows other names for the same thing, and shows the closest products before it shows nothing.

type Searchable = { name: string; brand: string; category: string; search: string }
export type SearchEntry<T> = { product: T; title: string; name: string; all: string; child: boolean }
export type SearchIndex<T> = { entries: SearchEntry<T>[]; vocabulary: string[] }
/** `close` means that nothing fits every word. `corrected` is the search with its spelling mistakes put right. */
export type SearchResult<T> = { found: { product: T; score: number }[]; close: boolean; corrected: string }

/** One way of writing for the products and for the search: "Sun Block", "sun cream" and "sunscreen" become the same word. */
export function plain(value: string) {
  return value.toLowerCase().normalize('NFKC').replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{M}\p{N}%.]+/gu, ' ')
    .replace(/\bface wash/g, 'facewash').replace(/\bbody wash/g, 'bodywash').replace(/\blip balm/g, 'lipbalm')
    .replace(/\bsun ?(screen|block|cream)/g, 'sunscreen').replace(/moisturis/g, 'moisturiz').replace(/\bderma co\b/g, 'dermaco')
    .replace(/\bvit\.? ?(c|e|b12)\b/g, 'vitamin $1').replace(/\bspf ?(\d)/g, 'spf $1')
    .replace(/\bnapp(y|ies)\b/g, 'diaper').replace(/\bdark (spot|mark|patch)(e?s)?\b/g, 'darkspot').replace(/\banti ?age?ing\b/g, 'antiaging')
    .replace(/\s+/g, ' ').trim()
}

/** Without spaces, so that a name fits while it is being typed: "face w" is the start of "facewash". */
const joined = (value: string) => plain(value).replace(/ /g, '')

// Words that say nothing about the product.
const IGNORED = new Set('a an and any best buy cheap cost for from good i in is ka ko lai me my need nepal of on or please price product products shop some the to want which with'.split(' '))
// These words count only when there is nothing else: "oily skin" is about "oily".
const WEAK = new Set(['skin', 'face', 'care', 'type'])
// What customers write, and the words that stand on the products.
const ALSO = new Map(Object.entries({
  pimple: ['acne', 'salicylic'], acne: ['pimple'], darkspot: ['pigment', 'arbutin', 'kojic', 'tranexamic'], pigmentation: ['pigment', 'arbutin', 'kojic', 'darkspot'],
  antiaging: ['aging', 'ageing', 'anti age', 'wrinkle', 'retinol', 'peptide'], wrinkle: ['antiaging', 'aging', 'ageing', 'retinol'],
  oily: ['oil free', 'oil control', 'matte', 'aqua'], whitening: ['whiten', 'lighten', 'bright'], brightening: ['bright', 'lighten', 'glow'], glowing: ['glow', 'bright'],
  cica: ['centella'], centella: ['cica'], cleanser: ['facewash'], facewash: ['cleanser'],
}))

// These come later in the list, unless the customer asks for a child.
const FOR_CHILDREN = /\b(baby|babies|kids?|child(ren)?|diapers?)\b/i

const singular = (word: string) => (word.length > 3 && /[^su]s$/.test(word) ? word.slice(0, -1) : word)

/** The number of typing mistakes between two words. Two letters in the wrong order count as one mistake. */
function mistakes(a: string, b: string, limit: number) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  let before: number[] = []
  let row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1)
    }
    before = row
    row = next
  }
  return row[b.length]
}

export function buildSearchIndex<T extends Searchable>(products: T[]): SearchIndex<T> {
  const entries = products.map((product) => {
    const title = plain(`${product.brand} ${product.name}`)
    // The space in front makes it possible to look for the start of a word.
    return { product, title: ` ${title}`, name: joined(product.name), all: ` ${title} ${plain(`${product.category} ${product.search}`)}`, child: FOR_CHILDREN.test(`${product.category} ${product.name}`) }
  })
  const vocabulary = [...new Set([...entries.flatMap((entry) => entry.all.split(' ')), ...ALSO.keys()])].filter((word) => word.length > 3 && !/\d/.test(word))
  return { entries, vocabulary }
}

export function searchShop<T>({ entries, vocabulary }: SearchIndex<T>, query: string): SearchResult<T> {
  const wanted = plain(query)
  const words = [...new Set(wanted.split(' ').filter(Boolean))].slice(0, 12)
  const has = (word: string) => entries.some(({ all }) => all.includes(word))
  const useful = words.filter((word) => !IGNORED.has(word)).map(singular).flatMap((word) => {
    if (word.length < 6 || ALSO.has(word) || has(word)) return [word]
    // Two words written together: "cetaphillotion", "nightcream".
    for (let cut = word.length - 3; cut > 2; cut -= 1) if (has(` ${word.slice(0, cut)} `) && has(` ${word.slice(cut)}`)) return [word.slice(0, cut), word.slice(cut)]
    const kind = /^(.{3,})(cream|lotion|serum|shampoo|soap|powder)$/.exec(word)
    return kind ? [kind[1], kind[2]] : [word]
  })
  const strong = useful.filter((word) => !WEAK.has(word))
  // "best price" alone names no product, but "the good" is a brand.
  const named = useful.length || !words.length || !has(` ${wanted}`) ? useful : words
  const terms = strong.length ? strong : named
  if (!terms.length) return { found: entries.map(({ product }) => ({ product, score: 0 })), close: false, corrected: '' }

  const forChild = FOR_CHILDREN.test(wanted)
  let corrected = ''
  // For each word: the ways to find it in a product.
  const tests = terms.map((term) => {
    const starts = [term, ...(ALSO.get(term) || [])].map((word) => ` ${word}`)
    if (entries.some(({ all }) => starts.some((word) => all.includes(word)))) return starts
    if (term.length > 2 && has(term)) return [term]
    if (term.length < 4 || /\d/.test(term)) return starts
    const limit = term.length > 6 ? 2 : 1
    let nearest = limit + 1
    let closest: string[] = []
    for (const word of vocabulary) {
      if (word[0] !== term[0]) continue
      const count = mistakes(term, singular(word), limit)
      if (count > limit || count > nearest) continue
      if (count < nearest) { nearest = count; closest = [] }
      closest.push(singular(word))
    }
    if (!closest.length) return starts
    corrected = (corrected || terms.join(' ')).replace(term, closest[0])
    return closest.flatMap((word) => [word, ...(ALSO.get(word) || [])]).map((word) => ` ${word}`)
  })

  const start = joined(query)
  const scored = entries.map(({ product, title, name, all, child }) => {
    const begins = name.startsWith(start)
    const hits = begins ? tests.length : tests.filter((ways) => ways.some((word) => all.includes(word))).length
    const inTitle = tests.filter((ways) => ways.some((word) => title.includes(word))).length
    const exact = tests.filter((ways) => title.includes(ways[0])).length
    return { product, hits, score: hits * 100 + inTitle * 10 + exact + (begins || title.includes(` ${wanted}`) ? 50 : 0) + (begins ? 5 : 0) - (child && !forChild ? 60 : 0) }
  })
  const most = scored.reduce((best, { hits }) => Math.max(best, hits), 0)
  return { found: most ? scored.filter(({ hits }) => hits === most) : [], close: most > 0 && most < terms.length, corrected }
}
