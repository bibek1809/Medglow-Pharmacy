import { getProducts } from '@/lib/products'
import type { Product } from '@/lib/product-types'

const CACHE_MS = 60_000
let cached: { at: number; products: Product[] } | null = null

/** The catalogue, kept for a minute so a busy chat does not reload it for every message. */
export async function getCachedProducts() {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.products
  const products = await getProducts()
  cached = { at: Date.now(), products }
  return products
}

const STOP_WORDS = new Set('together combine mix layer same time clear wedding month week day a an the and or for of to in on is are am be i im my me we you your he she his her do does did have has had can could would will should want need buy get give show tell send find search searching looking look see link url page website web site online open what which who where when why how much many price cost rate available availability stock any some with please best good great nice about there this that these those it its if so but not also just only from by at as ok okay hi hello hey namaste thanks thank product products item items suggest recommend help build routine use using under below less than within max upto npr rs rupees skin care skincare type cha chha chhan ko ma mero malai lai kati ho xa huncha chaiyo chahiyo dinus dinu garna garne paincha painchha kun ramro'.split(' '))

// Nepali words, in both scripts, for things customers ask for.
const NEPALI: [RegExp, string][] = [
  [/सनस्क्रि[नम]/g, ' sunscreen '], [/साबुन|sabun/g, ' soap '], [/श्?या?म्पु|शेम्पु|स्याम्पु/g, ' shampoo '], [/क्रि?म|क्रीम/g, ' cream '], [/लोसन/g, ' lotion '],
  [/फेस ?वास/g, ' facewash '], [/डाइपर|डायपर/g, ' diaper '], [/बच्चा|बच्चाको|शिशु|\bbach?cha(ko)?\b|\bbacha\b/g, ' baby '], [/तेल|\btel\b/g, ' oil '],
  [/डन्डिफोर|डण्डिफोर|\bdand[iy]?for\b/g, ' acne '], [/सुक्खा|सुख्खा|\bsukk?h?a\b/g, ' dry '], [/चिल्लो|\bchill?o\b/g, ' oily '], [/दाग|\bdaag?\b/g, ' spot '], [/चाया|पोतो|\bchaya\b|\bpoto\b/g, ' pigmentation '], [/चाया/g, ' pigmentation '],
]

// What customers ask for, and the words that appear in matching products.
const RELATED: Record<string, string[]> = {
  acne: ['acne', 'salicylic', 'niacinamide'], pimple: ['acne', 'salicylic', 'niacinamide'], breakout: ['acne', 'salicylic'], blackhead: ['salicylic', 'charcoal'],
  oily: ['oil-free', 'niacinamide', 'salicylic', 'gel'], dry: ['moisturizer', 'moisturizing', 'ceramide', 'hyaluronic', 'hydrating'], sensitive: ['gentle', 'centella', 'ceramide'],
  dull: ['vitamin c', 'glow', 'brightening'], pigmentation: ['arbutin', 'vitamin c', 'niacinamide', 'kojic'], melasma: ['sunscreen', 'arbutin', 'niacinamide'], spot: ['arbutin', 'vitamin c', 'niacinamide'],
  sunscreen: ['sunscreen', 'spf', 'sun'], sunblock: ['sunscreen', 'spf'], spf: ['sunscreen', 'spf'],
  facewash: ['facewash', 'cleanser'], cleanser: ['cleanser', 'facewash'], moisturiser: ['moisturizer', 'moisturizing'], moisturizer: ['moisturizer', 'moisturizing'],
  nappy: ['diaper'], rash: ['rash', 'diaper cream'], wrinkle: ['retinol', 'anti aging'], aging: ['retinol', 'anti aging'], chapped: ['lip balm'],
}

function normalize(value: string) {
  return value.toLowerCase().replace(/johnson['’]?s/g, 'johnsons').replace(/face\s*wash/g, 'facewash').replace(/sun\s+(screen|block)/g, 'sun$1')
    .replace(/(\d)\s+(ml|gm?s?|pcs)\b/g, '$1$2').replace(/(\d)(gms?)\b/g, '$1g').replace(/[^a-z0-9%+.]/g, ' ')
}

function words(value: string) {
  return normalize(value).split(/\s+/)
    .map((word) => word.replace(/^\.+|\.+$/g, ''))
    .map((word) => (word.length > 4 && /[^s]s$/.test(word) ? word.slice(0, -1) : word))
    .filter((word) => (word.length > 1 || /\d/.test(word)) && !STOP_WORDS.has(word))
}

function closeEnough(a: string, b: string) {
  const limit = a.length >= 8 ? 2 : 1
  if (Math.abs(a.length - b.length) > limit || a[0] !== b[0]) return false
  let row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i]
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length] <= limit
}

type Entry = { product: Product; title: string[]; name: string[]; details: string }
let index: { source: Product[]; entries: Entry[]; vocabulary: Set<string> } | null = null
function getIndex(catalogue: Product[]) {
  if (index?.source === catalogue) return index
  const entries = catalogue.map((product): Entry => ({
    product,
    title: [...new Set(words(`${product.brand} ${product.name} ${product.size}`))],
    name: [...new Set(words(product.name))],
    details: ` ${product.category} ${product.keyIngredients} ${product.description}`.toLowerCase(),
  }))
  const vocabulary = new Set([...entries.flatMap((entry) => entry.title), ...Object.keys(RELATED)])
  index = { source: catalogue, entries, vocabulary }
  return index
}

const CHILD_WORDS = /\b(bab(y|ies)|newborns?|infants?|toddlers?|kids?|child(ren)?|nappy|nappies|diapers?|teeth(er|ing)|cradle cap|(my|our) (little )?(son|daughter)|bach?cha(ko)?|nani(ko)?|babu(ko)?)\b|\b\d+[- ]?(months?|mahina)\b(?! ago)|बच्चा|शिशु|नानी|डाइपर/i
const ADULT_WORDS = /\b(adults?|for (me|myself|men|women)|my (own )?(face|skin)|mero|malai)\b|मेरो|मलाई/i

/** Made for babies or children, whatever shelf it is on. */
export const isForChildren = (product: Product) => product.department === 'baby-care' || /\b(baby|babies|kids?|child(ren)?|infant|newborn|kodomo|aiwibi|mumbuds)\b/i.test(`${product.brand} ${product.name}`)

/** True when the customer asks for a baby or a child. The newest message decides, then the ones before it. */
export function asksForChild(message: string, earlier = '') {
  if (CHILD_WORDS.test(message)) return true
  return !ADULT_WORDS.test(message) && CHILD_WORDS.test(earlier)
}

const BUDGET = /(?:under|below|less than|within|up ?to|max(?:imum)?|bhanda kam)\s*(?:npr|rs\.?|रु\.?)?\s*(\d[\d,]*)(?!\s*(?:ml|g|%))/

/** `exact` means the customer named this product, not only a kind of product. */
export type ProductMatch = { product: Product; score: number; exact: boolean }

/** Products for children only come up when the question is about a child, or names that product or its brand. */
export function searchProducts(catalogue: Product[], question: string, limit = 12, forChild = asksForChild(question)): ProductMatch[] {
  const { entries, vocabulary } = getIndex(catalogue)
  let query = question.toLowerCase()
  for (const [pattern, english] of NEPALI) query = query.replace(pattern, english)
  const budgetMatch = query.match(BUDGET)
  const budget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, '')) : null
  if (budgetMatch) query = query.replace(budgetMatch[0], ' ')

  const vocabularyList = [...vocabulary]
  const terms = [...new Set(words(query))].slice(0, 25).map((term) => {
    if (term.length < 5 || /\d/.test(term) || vocabularyList.some((word) => word.startsWith(term))) return term
    return vocabularyList.find((word) => word.length >= 4 && closeEnough(term, word)) || term // spelling mistakes
  })
  if (!terms.length) return []

  const matches: ProductMatch[] = []
  for (const { product, title, name, details } of entries) {
    if (budget !== null && (product.price === null || product.price > budget)) continue
    let score = 0
    let titleHits = 0
    for (const term of terms) {
      if (title.includes(term)) { score += 6; titleHits += 1 }
      else if (term.length > 2 && title.some((word) => word.startsWith(term))) { score += 5; titleHits += 1 }
      else if (term.length > 2 && details.includes(term)) score += 1
      for (const related of RELATED[term] || []) {
        if (title.includes(related) || (related.includes(' ') && normalize(product.name).includes(related))) score += 3
        else if (details.includes(related)) score += 1
      }
    }
    if (!score) continue
    const coverage = name.length ? name.filter((word) => terms.includes(word)).length / name.length : 0
    score += coverage * 6
    if (forChild) score += isForChildren(product) ? 3 : -4
    else if (isForChildren(product) && coverage < 0.8 && !words(product.brand).some((word) => terms.includes(word))) continue
    if (product.inStock && product.price !== null) score += 1
    if (product.image) score += 0.5
    if (score > 1.5) matches.push({ product, score, exact: titleHits >= 2 && (coverage >= 0.8 || titleHits === terms.length) })
  }
  return matches.sort((a, b) => b.score - a.score || a.product.name.localeCompare(b.product.name)).slice(0, limit)
}

const ROUTINE_STEPS = [/facewash|cleanser/, /moisturi[sz]|lotion|cream/, /sunscreen|spf/, /serum/]

/** A few products for each step of a routine, best fit for the customer's concern first. */
export function searchRoutine(catalogue: Product[], concern: string): ProductMatch[] {
  const scores = new Map(searchProducts(catalogue, concern, catalogue.length).map((match) => [match.product.id, match.score]))
  const used = new Set<string>()
  return ROUTINE_STEPS.flatMap((step) => catalogue
    .filter((product) => product.department === 'skincare' && product.inStock && product.price !== null && !used.has(product.id) && step.test(normalize(product.name)))
    .map((product) => ({ product, score: (scores.get(product.id) || 0) + (product.image ? 0.5 : 0), exact: false }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((match) => { used.add(match.product.id); return match }))
}
