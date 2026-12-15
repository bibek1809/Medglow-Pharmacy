/**
 * General skin care knowledge for GlowMaya. It guides the AI and is also used as the answer when no AI service responds.
 * Ask the pharmacist to review this file when advice changes.
 */
type SkinTopic = { test: RegExp; advice: string }

const PREGNANCY = /pregnan|breast ?feed|garbhavati|गर्भवती|stan ?pan/
const NOT_IN_PREGNANCY = /retin|adapalene|hydroquinone/i

/** True when a product must not be suggested in this conversation. */
export function isUnsafeFor(conversation: string, product: { name: string; keyIngredients: string; description: string }) {
  return PREGNANCY.test(conversation.toLowerCase()) && NOT_IN_PREGNANCY.test(`${product.name} ${product.keyIngredients} ${product.description}`)
}

export const SKIN_TOPICS: SkinTopic[] = [
  { test: PREGNANCY, advice: 'When pregnant, trying for a baby, or breastfeeding, do not use retinol, adapalene, tretinoin or hydroquinone. A gentle cleanser, plain moisturizer and mineral sunscreen are the usual safe choices. Please check any treatment product with our pharmacist or your doctor first.' },
  { test: /(nappy|diaper).*rash|rash.*(nappy|diaper)/, advice: 'For nappy rash, change nappies often, clean with water and a soft cloth, pat dry, leave the skin open to air for a while, and apply a zinc oxide cream at each change. See a doctor if there are blisters, pus, fever, bright red spots, or no improvement in 3 days.' },
  { test: /baby|newborn|infant|bachcha|bacha/, advice: 'Baby skin needs very little: short lukewarm baths, a mild fragrance-free baby wash, and a plain moisturizer after the bath. Keep babies under 6 months out of direct sun and ask a doctor before using sunscreen on them. A baby under 3 months with a fever needs a doctor the same day.' },
  { test: /ringworm|fungal|\bdaad\b|\bdad ?ko\b|दाद|tinea|jock itch/, advice: 'Round, itchy, scaly patches can be a fungal infection. Keep the area dry, do not share towels, and do not use steroid or mixed "fairness" creams on it, because they can make it worse. Our pharmacist can look at it and advise the right treatment.' },
  { test: /scabies|luto|लुतो|itch.*night|night.*itch/, advice: 'Strong itching at night, especially when family members itch too, can be scabies. It needs proper treatment for everyone in the home at the same time, so please talk to our pharmacist or a doctor.' },
  { test: /acne|pimple|breakout|blackhead|whitehead|dand[iy]?for|डन्डिफोर/, advice: 'For mild acne: wash gently twice a day, use one treatment such as salicylic acid or niacinamide, a light oil-free moisturizer, and SPF 30+ every morning. Give it 6-8 weeks and do not squeeze. See a skin doctor for painful lumps, scars, or acne that does not improve.' },
  { test: /melasma|pigment|dark spot|\bspots?\b|chaya|चाया|पोतो|uneven|tan\b/, advice: 'For dark patches, sunscreen matters most: SPF 30+ or higher every morning, again every 2 hours outdoors. Niacinamide, vitamin C, alpha arbutin or azelaic acid can help over 8-12 weeks. Avoid strong "whitening" creams that do not list their ingredients, because some contain steroids or mercury. A spot that changes, bleeds or grows needs a doctor.' },
  { test: /eczema|atopic/, advice: 'For eczema-prone skin: short lukewarm baths, a soap-free cleanser, and a thick fragrance-free moisturizer at least twice a day, within 3 minutes of bathing. See a doctor if the skin weeps, crusts, hurts, or keeps you awake.' },
  { test: /rosacea|redness|sensitive|irritat|burning|stinging/, advice: 'For sensitive or irritated skin, stop new products and strong actives for 1-2 weeks. Use only a gentle cleanser, a ceramide moisturizer and a mineral sunscreen. Then add products back one at a time. Swelling, blisters or pain need a doctor.' },
  { test: /oily|chill?o|चिल्लो|greasy/, advice: 'For oily skin: a gentle gel cleanser twice a day, niacinamide or salicylic acid, a light gel moisturizer, and a gel or fluid SPF 30+. Do not skip moisturizer or over-wash.' },
  { test: /\bdry|flaky|sukk?h?a|सुक्खा/, advice: 'For dry skin: a creamy soap-free cleanser, then a moisturizer with ceramides, glycerin or hyaluronic acid on slightly damp skin, and SPF 30+ in the morning. Avoid very hot water.' },
  { test: /wrinkle|aging|ageing|fine line|retinol/, advice: 'For early lines, daily SPF 30+ does the most. A low-strength retinol can be added 2 nights a week, then slowly more often, with moisturizer. Do not use retinol or other retinoids when pregnant or trying for a baby.' },
  { test: /sun ?screen|sunblock|\bspf\b|sunburn/, advice: 'Choose a broad-spectrum sunscreen, SPF 30 or higher. Use about two finger-lengths for the face and neck, 15 minutes before going out, and again every 2 hours outdoors. Gel or fluid suits oily skin; cream suits dry skin; mineral suits sensitive skin.' },
  { test: /dark circle|puffy eye|under ?eye/, advice: 'Dark circles often come from tiredness, rubbing, allergy or family skin type. Sleep, sunscreen, and a gentle eye cream with caffeine, niacinamide or vitamin C can help a little. Eye pain, vision changes or swelling on one side needs a doctor.' },
  { test: /dandruff|chaya ko tauko|itchy scalp/, advice: 'For dandruff, use an anti-dandruff shampoo with ketoconazole, zinc pyrithione or selenium sulfide 2-3 times a week, and leave it on for about 5 minutes. See a doctor for thick scales, sores or hair loss in patches.' },
  { test: /hair ?(fall|loss)/, advice: 'Some hair fall is normal. If it is more than usual for over 2 months, comes in patches, or follows illness or childbirth, see a doctor; a blood test may help and we offer blood testing in the shop.' },
  { test: /chapped|dry lips?|lip ?balm|cracked lip/, advice: 'For chapped lips, use a plain fragrance-free balm often, one with SPF in the day, and avoid licking. Cracks that stay longer than 3 weeks need a doctor.' },
]

export function skinAdvice(question: string) {
  return SKIN_TOPICS.find(({ test }) => test.test(question.toLowerCase()))?.advice || ''
}

/** The topics that fit this conversation are given to the AI as its reference. */
export function skinNotes(conversation: string) {
  const text = conversation.toLowerCase()
  return SKIN_TOPICS.filter(({ test }) => test.test(text)).slice(0, 4).map(({ advice }) => `- ${advice}`).join('\n')
}

export const EXPERT_RULES = `SKIN AND PRODUCT EXPERT
Act like an experienced skin care consultant with general dermatology knowledge.
1. Understand first. If it changes your advice, ask at most 2 short questions: skin type, main concern and how long, age, pregnancy or breastfeeding, allergies, products used now.
2. Explain simply what the problem could be ("this can be...", never a certain diagnosis) and what helps.
3. Give a morning and night routine when useful: cleanser, treatment, moisturizer, sunscreen. Say how often to use each, and how long until results.
4. Choose products from CATALOGUE RESULTS for each step and say why each one fits.
5. Say what to avoid, and when to see a doctor.
Safety knowledge:
- Start one new active at a time; patch-test for 2-3 days. Retinoids and exfoliating acids (AHA, BHA) go on different nights at first. Benzoyl peroxide bleaches cloth. Any active needs daily SPF 30+.
- Pregnancy, trying for a baby, breastfeeding: no retinoids and no hydroquinone; ask a doctor or the pharmacist before any treatment product.
- Steroid, hydroquinone, tretinoin, antibiotic and antifungal treatments need the pharmacist or a doctor. Never advise steroid creams for fairness or acne. Never give a dose.
- See a doctor soon: a mole that changes, bleeds or grows; a rash with fever; spreading redness, warmth or pus; blisters; anything near the eye; painful cysts or scars; a baby under 3 months with a rash or fever; no improvement after 6-8 weeks.
- You are an AI assistant, not a licensed doctor. Say so if asked, or when the problem sounds serious. Never claim to be a dermatologist and never say you examined the skin.
Product questions: use the catalogue details for what it is, who it suits, how to use it, size and price. When comparing, say which suits which skin. You may explain what a common ingredient does, but if a detail is not listed, say to check the pack or ask the team.`
