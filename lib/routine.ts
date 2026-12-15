import { canOrder, formatNPR, type Product } from '@/lib/product-types'

/** Builds the "Find my routine" answer from the catalogue. It needs no AI, so it always works. */
export const SKIN_TYPES = ['Oily', 'Dry', 'Combination', 'Sensitive', 'Not sure'] as const
export const CONCERNS = ['Acne', 'Dark spots', 'Dullness', 'Dryness', 'Fine lines'] as const
export type RoutineChoice = { skin: (typeof SKIN_TYPES)[number]; concern: (typeof CONCERNS)[number]; budget: number | null }

export function readRoutineChoice(value: unknown): RoutineChoice | null {
  if (!value || typeof value !== 'object') return null
  const { skin, concern, budget } = value as Record<string, unknown>
  const skinType = SKIN_TYPES.find((item) => item === skin)
  const mainConcern = CONCERNS.find((item) => item === concern)
  if (!skinType || !mainConcern) return null
  return { skin: skinType, concern: mainConcern, budget: typeof budget === 'number' && budget > 0 ? budget : null }
}

// Only products for the adult face belong in a face routine.
const NOT_FACE = /baby|kid|child|hair|scalp|shampoo|conditioner|body|hand|foot|feet|heel|crack|lip|eye|lash|brow|intimate|hygiene|vagina|shav|beard|diaper|nappy|rash|teeth|tooth|oil\b|soap|\bbar\b|talc|powder|deo|perfume|mask|patch|scrub|peel|wipe|stretch|nipple|itch|antisept|burn|wound|hydroquinone|steroid/i
const STEPS = {
  wash: { is: /face ?wash|cleanser/i, not: /sunscreen|spf/i },
  treat: { is: /serum/i, not: /sunscreen|spf|face ?wash|cleanser/i },
  moisturise: { is: /moisturi[sz]|lotion|gel cream|face cream|\bcream\b/i, not: /sunscreen|sun ?block|spf|face ?wash|cleanser|serum|acne|retin|kojic|glyco|whiten|lighten|fair|derma ?roller/i },
  protect: { is: /sunscreen|sun ?block|\bspf\b/i, not: /face ?wash|cleanser/i },
} as const
type Step = keyof typeof STEPS

const FOR_CONCERN: Record<RoutineChoice['concern'], { wash: RegExp; treat: RegExp; nightOnly?: boolean; why: string; avoid: string; weeks: string }> = {
  Acne: { wash: /salicylic|acne|tea tree|niacinamide/i, treat: /niacinamide|salicylic|azelaic/i, why: 'Niacinamide and salicylic acid calm oil and keep pores clear.', avoid: 'Do not squeeze pimples or scrub your face.', weeks: '6 to 8 weeks' },
  'Dark spots': { wash: /vitamin c|niacinamide|gentle|bright/i, treat: /arbutin|kojic|tranexamic|azelaic|vitamin c|niacinamide/i, why: 'Alpha arbutin, kojic acid, azelaic acid and vitamin C slowly fade marks.', avoid: 'Without sunscreen the marks come back, so do not skip it.', weeks: '8 to 12 weeks' },
  Dullness: { wash: /vitamin c|bright|glow|gentle/i, treat: /vitamin c|niacinamide|glow/i, why: 'Vitamin C brightens tired-looking skin.', avoid: 'Do not scrub hard. It makes skin rough, not bright.', weeks: '4 to 8 weeks' },
  Dryness: { wash: /hydrat|gentle|cream|ceramide|moisturi/i, treat: /hyaluronic|ceramide|b5|hydrat/i, why: 'Hyaluronic acid and ceramides hold water in the skin.', avoid: 'Avoid very hot water and strong foaming soap.', weeks: '1 to 3 weeks' },
  'Fine lines': { wash: /hydrat|gentle|cream/i, treat: /retinol|peptide|bakuchiol|vitamin c/i, nightOnly: true, why: 'Retinol, vitamin C and peptides smooth fine lines with time.', avoid: 'Do not use retinol when pregnant, trying for a baby or breastfeeding.', weeks: '12 weeks or more' },
}
const FOR_SKIN: Record<RoutineChoice['skin'], { likes: RegExp; tip: string }> = {
  Oily: { likes: /oil[- ]?free|oily|gel|matte|light|foam|fluid/i, tip: 'Oily skin still needs moisturizer. Light gels feel best.' },
  Dry: { likes: /dry|cream|ceramide|hydrat|nourish|rich/i, tip: 'Put moisturizer on while your skin is still a little damp.' },
  Combination: { likes: /gel|light|gentle|all skin/i, tip: 'Use a little more moisturizer on dry cheeks and less on the nose and forehead.' },
  Sensitive: { likes: /sensitive|gentle|cica|centella|ceramide|fragrance[- ]?free|mineral|sooth/i, tip: 'Try each new product behind the ear for 2 to 3 days first, and start the serum every third night.' },
  'Not sure': { likes: /gentle|all skin|light/i, tip: 'To find your skin type, wash your face and wait one hour. Shiny all over is oily, tight is dry, shiny only on the nose and forehead is combination.' },
}

function choose(catalogue: Product[], step: Step, choice: RoutineChoice, used: Set<string>) {
  const rule = STEPS[step]
  const concern = FOR_CONCERN[choice.concern]
  const wanted = step === 'wash' ? concern.wash : step === 'treat' ? concern.treat : null
  let best: { product: Product; score: number } | null = null
  for (const product of catalogue) {
    const title = `${product.name} ${product.category}`
    if (product.department !== 'skincare' || !canOrder(product) || used.has(product.id)) continue
    if (choice.budget !== null && (product.price || 0) > choice.budget) continue
    if (!rule.is.test(product.name) || rule.not.test(product.name) || NOT_FACE.test(title)) continue
    const details = `${product.keyIngredients} ${product.description}`
    let score = 0
    if (wanted) score += wanted.test(product.name) ? 8 : wanted.test(details) ? 4 : 0
    if (step === 'treat' && !score) continue // a serum that does not fit the concern is worse than none
    if (choice.skin === 'Sensitive' && /retinol|glycolic|\baha\b|10 ?%|20 ?%|30 ?%/i.test(product.name)) score -= 6
    score += FOR_SKIN[choice.skin].likes.test(product.name) ? 4 : FOR_SKIN[choice.skin].likes.test(details) ? 2 : 0
    if (product.image) score += 1
    if (product.featured) score += 1
    if (!best || score > best.score) best = { product, score }
  }
  if (best) used.add(best.product.id)
  return best?.product
}

export function buildRoutine(catalogue: Product[], choice: RoutineChoice): { reply: string; products: Product[] } {
  const used = new Set<string>()
  const wash = choose(catalogue, 'wash', choice, used)
  const treat = choose(catalogue, 'treat', choice, used)
  const moisturise = choose(catalogue, 'moisturise', choice, used)
  const protect = choose(catalogue, 'protect', choice, used)
  const concern = FOR_CONCERN[choice.concern]
  const name = (product: Product | undefined, fallback: string) => (product ? `${product.name} (${formatNPR(product.price, product.currency)})` : fallback)
  const treatNight = concern.nightOnly || (treat ? /retinol/i.test(treat.name) : false)

  const serum = `Serum: ${name(treat, 'ask our team which serum suits you')}`
  const morning = [
    `Wash: ${name(wash, 'a gentle face wash')}`,
    ...(treatNight ? [] : [`${serum}, 2 to 3 drops`]),
    `Moisturizer: ${name(moisturise, 'a light moisturizer')}`,
    `Sunscreen: ${name(protect, 'SPF 30 or higher')}, two finger-lengths, again every 2 hours outdoors`,
  ]
  const night = [
    'Wash with the same face wash',
    ...(treatNight ? [`${serum}. Start with 2 nights a week`] : []),
    'The same moisturizer',
  ]
  const list = (steps: string[]) => steps.map((step, index) => `${index + 1}. ${step}`).join('\n')
  const skinText = choice.skin === 'Not sure' ? 'your skin' : `${choice.skin.toLowerCase()} skin`
  const reply = [
    `Here is a simple routine for ${skinText} and ${choice.concern.toLowerCase()}.`,
    `Morning\n${list(morning)}`,
    `Night\n${list(night)}`,
    `Why this works: ${concern.why} ${FOR_SKIN[choice.skin].tip}`,
    `Start with the wash, moisturizer and sunscreen. Add the serum after one week. You can expect results in about ${concern.weeks}. ${concern.avoid}`,
    'See a skin doctor if your skin hurts, swells or gets worse. Are you pregnant, or using any skin medicine now? Tell me and I will change the routine.',
  ].join('\n\n')
  return { reply, products: [wash, treat, moisturise, protect].filter((product): product is Product => Boolean(product)) }
}
