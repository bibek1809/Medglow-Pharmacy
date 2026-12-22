/**
 * General skin care knowledge for GlowMaya. It guides the AI and is also used as the answer when no AI service responds.
 * Ask the pharmacist to review this file when advice changes.
 */
import { NEPALI_ADVICE } from '@/lib/nepali-words'

type SkinTopic = { id: string; test: RegExp; advice: string }

export const PREGNANCY = /pregnan|breast[- ]?fe+d|garbhavati|गर्भवती|stan ?pan|post[- ]?partum|sutkeri|सुत्केरी|\b(after|since) (i )?(having|had|giving birth|delivering)\b.{0,15}\b(baby|child|son|daughter)|(after|since) (my |the |our )?(baby|child|son|daughter) was born|child ?birth|janm\w* ?pach?h?i|जन्म\S* ?पछि|(hair|acne|pimple|skin|spot|melasma|stretch mark).{0,30}after (my )?delivery/
const NOT_IN_PREGNANCY = /retin|adapalene|hydroquinone/i

export const CHILD_WORDS = /\b(bab(y|ies)|newborns?|infants?|toddlers?|kids?|child(ren)?|nappy|nappies|diapers?|teeth(er|ing)|cradle cap|(my|our) (little )?(son|daughter)|bach?cha(ko)?|nani(ko)?|babu(ko)?)\b|\b\d+[- ]?(months?|mahina)\b(?! ago)|बच्चा|शिशु|नानी|डाइपर/i
/** "after having a baby", "since my son was born", "baccha janmepachhi": the baby only tells when it started. */
const AFTER_BIRTH = /\b(after|since)\s+(i\s+)?(having|had|giving birth to|delivering|delivered)\s+(a|my|the|our)?\s*((first|second|third|new|\d+(st|nd|rd))\s+)?(baby|child|kid|son|daughter)\b|\b(after|since)\s+(my|the|our)?\s*(baby|child|kid|son|daughter)('s)?\s+(was born|birth|delivery)\b|\bafter (the |my )?baby\s*(?=$|[,.?!]|\b(what|which|how|can|and|please)\b)|\bchild ?birth\b|\b(baccha|bachcha|bacha|baby)\s+(janm\w*|bhay\w*|bhae\w*)\s*pach?h?i\b|(बच्चा|baby)\s*(जन्म\S*|भए)\s?पछि/gi
/** "My baby was just born", "I just had a baby": only a time when the rest is about the parent's own skin. */
const NEW_BABY = /\b(my|our|the) (baby|child|son|daughter) (was |is |has been )?(just |only |recently |newly )*born\b(?! with)|\bi (have )?(just |recently )*(had|got|delivered|gave birth to|given birth to) (a |my |our )?(\w+ )?(baby|child|son|daughter)\b|\b(baccha|bachcha|bacha|baby) (bhar?kh?ar )?(janm\w*|bhay\w*|bhae\w*)\b|बच्चा (भर्खर )?(जन्म\S*|भए\S*|भयो)/gi
const OWN_BODY = /\bmy (own )?(face|skin|hair|cheeks?|nose|chin|forehead|neck|back|belly|stomach|hands?|legs?|arms?|lips?|scalp)\b(?! (cream|wash|lotion|powder|oil|product|moistur|serum|soap))|\bmero (anuhar|chh?h?ala|kapal|gala)|मेरो (अनुहार|छाला|कपाल|गाला)/i
const ABOUT_CHILD = /\b(baby|child|kid|son|daughter|newborn|infant|old)('s|s)?\s+(has|have|had|is|was|got|gets|with|skin|face|body|cheeks?|head|hair|lotion|cream|oil|powder|wash|soap|shampoo|products?|wipes|rash|too|also)\b|\b(for|on|to|of) (my |the |our |a |his |her )?(\d+\S* \w+ old )?(little )?(baby|child|kid|son|daughter|newborn|infant|him|her)\b|\b(baby|child|son|daughter)'s\b|\bba(ch|c)?cha ?(ko|lai|haru)\b|\b(nani|babu) ?(ko|lai)\b|(बच्चा|नानी|शिशु)\s?(को|लाई|का|मा)/i

/** A mother (or father) asking about their own skin: a baby is named, but the products are for an adult. */
export function isParentsOwnSkin(question: string) {
  const rest = question.replace(AFTER_BIRTH, ' ')
  if (rest !== question && !CHILD_WORDS.test(rest)) return true
  return CHILD_WORDS.test(rest) && OWN_BODY.test(rest) && !ABOUT_CHILD.test(rest.replace(NEW_BABY, ' '))
}

/** True when a product must not be suggested in this conversation. */
export function isUnsafeFor(conversation: string, product: { name: string; keyIngredients: string; description: string }) {
  return (PREGNANCY.test(conversation.toLowerCase()) || isParentsOwnSkin(conversation)) && NOT_IN_PREGNANCY.test(`${product.name} ${product.keyIngredients} ${product.description}`)
}

export const SKIN_TOPICS: SkinTopic[] = [
  { id: 'pregnancy', test: PREGNANCY, advice: 'When pregnant, trying for a baby, or breastfeeding, do not use retinol, adapalene, tretinoin or hydroquinone. A gentle cleanser, plain moisturizer and mineral sunscreen are the usual safe choices. Please check any treatment product with our pharmacist or your doctor first.' },
  { id: 'nappy-rash', test: /(nappy|diaper).*rash|rash.*(nappy|diaper)/, advice: 'For nappy rash, change nappies often, clean with water and a soft cloth, pat dry, leave the skin open to air for a while, and apply a zinc oxide cream at each change. See a doctor if there are blisters, pus, fever, bright red spots, or no improvement in 3 days.' },
  { id: 'baby', test: /baby|newborn|infant|bachcha|bacha/, advice: 'Baby skin needs very little: short lukewarm baths, a mild fragrance-free baby wash, and a plain moisturizer after the bath. Keep babies under 6 months out of direct sun and ask a doctor before using sunscreen on them. A baby under 3 months with a fever needs a doctor the same day.' },
  { id: 'ringworm', test: /ringworm|fungal|\bdaad\b|\bdad ?ko\b|दाद|tinea|jock itch/, advice: 'Round, itchy, scaly patches can be a fungal infection. Keep the area dry, do not share towels, and do not use steroid or mixed "fairness" creams on it, because they can make it worse. Our pharmacist can look at it and advise the right treatment.' },
  { id: 'scabies', test: /scabies|luto|लुतो|itch.*night|night.*itch/, advice: 'Strong itching at night, especially when family members itch too, can be scabies. It needs proper treatment for everyone in the home at the same time, so please talk to our pharmacist or a doctor.' },
  { id: 'acne', test: /acne|pimple|breakout|blackhead|whitehead|dand[iy]?for|डन्डिफोर/, advice: 'For mild acne: wash gently twice a day, use one treatment such as salicylic acid or niacinamide, a light oil-free moisturizer, and SPF 30+ every morning. Give it 6-8 weeks and do not squeeze. See a skin doctor for painful lumps, scars, or acne that does not improve.' },
  { id: 'dark-spots', test: /melasma|pigment|dark spot|\bspots?\b|uneven|\btan\b|whiten|fairness/, advice: 'For dark patches, sunscreen matters most: SPF 30+ or higher every morning, again every 2 hours outdoors. Niacinamide, vitamin C, alpha arbutin or azelaic acid can help over 8-12 weeks. Avoid strong "whitening" creams that do not list their ingredients, because some contain steroids or mercury. A spot that changes, bleeds or grows needs a doctor.' },
  { id: 'eczema', test: /eczema|atopic/, advice: 'For eczema-prone skin: short lukewarm baths, a soap-free cleanser, and a thick fragrance-free moisturizer at least twice a day, within 3 minutes of bathing. See a doctor if the skin weeps, crusts, hurts, or keeps you awake.' },
  { id: 'sensitive', test: /rosacea|redness|sensitive|irritat|burning|stinging/, advice: 'For sensitive or irritated skin, stop new products and strong actives for 1-2 weeks. Use only a gentle cleanser, a ceramide moisturizer and a mineral sunscreen. Then add products back one at a time. Swelling, blisters or pain need a doctor.' },
  { id: 'oily', test: /oily|chill?o|चिल्लो|greasy/, advice: 'For oily skin: a gentle gel cleanser twice a day, niacinamide or salicylic acid, a light gel moisturizer, and a gel or fluid SPF 30+. Do not skip moisturizer or over-wash.' },
  { id: 'dry', test: /\bdry|flaky|sukk?h?a|सुक्खा/, advice: 'For dry skin: a creamy soap-free cleanser, then a moisturizer with ceramides, glycerin or hyaluronic acid on slightly damp skin, and SPF 30+ in the morning. Avoid very hot water.' },
  { id: 'lines', test: /wrinkle|aging|ageing|fine line|retinol/, advice: 'For early lines, daily SPF 30+ does the most. A low-strength retinol can be added 2 nights a week, then slowly more often, with moisturizer. Do not use retinol or other retinoids when pregnant or trying for a baby.' },
  { id: 'sunscreen', test: /sun ?screen|sunblock|\bspf\b|sunburn/, advice: 'Choose a broad-spectrum sunscreen, SPF 30 or higher. Use about two finger-lengths for the face and neck, 15 minutes before going out, and again every 2 hours outdoors. Gel or fluid suits oily skin; cream suits dry skin; mineral suits sensitive skin.' },
  { id: 'dark-circles', test: /dark circle|puffy eye|under ?eye/, advice: 'Dark circles often come from tiredness, rubbing, allergy or family skin type. Sleep, sunscreen, and a gentle eye cream with caffeine, niacinamide or vitamin C can help a little. Eye pain, vision changes or swelling on one side needs a doctor.' },
  { id: 'dandruff', test: /dandruff|chaya ko tauko|itchy scalp/, advice: 'For dandruff, use an anti-dandruff shampoo with ketoconazole, zinc pyrithione or selenium sulfide 2-3 times a week, and leave it on for about 5 minutes. See a doctor for thick scales, sores or hair loss in patches.' },
  { id: 'hair-fall', test: /hair ?(fall|loss)/, advice: 'Some hair fall is normal. If it is more than usual for over 2 months, comes in patches, or follows illness or childbirth, see a doctor; a blood test may help and we offer blood testing in the shop.' },
  { id: 'lips', test: /chapped|dry lips?|lip ?balm|cracked lip/, advice: 'For chapped lips, use a plain fragrance-free balm often, one with SPF in the day, and avoid licking. Cracks that stay longer than 3 weeks need a doctor.' },
]

/** What common skin care ingredients do, and which ones go together. */
export const INGREDIENTS: SkinTopic[] = [
  { id: 'together', test: /\b(together|combine|mix(ing)?|layer(ing)?|same time|sang(a|ai)|apply first|use first)\b|सँगै/, advice: 'Order of use: cleanser, then the thinnest serum, then moisturizer, and sunscreen last in the morning. Niacinamide goes well with almost everything, including vitamin C. An easy plan is vitamin C in the morning and retinol at night. At first, do not use retinol and exfoliating acids (glycolic, lactic, salicylic) on the same night. Add one new active at a time, about 2 weeks apart.' },
  { id: 'niacinamide', test: /niacinamide/, advice: 'Niacinamide (vitamin B3) helps with oil, enlarged-looking pores, redness and dark marks. It suits most skin types. Use 2-5% once or twice a day after cleansing; 10% can sting sensitive skin. Expect results in 8-12 weeks.' },
  { id: 'vitamin-c', test: /vitamin ?c\b|ascorbic/, advice: 'Vitamin C brightens dull skin and supports sunscreen against sun damage. Use it in the morning after cleansing, then moisturizer and SPF 30+. Keep it closed and away from light; throw it away when it turns dark brown. Start every second day if your skin is sensitive.' },
  { id: 'salicylic', test: /salicylic|\bbha\b/, advice: 'Salicylic acid cleans inside pores, so it suits oily skin, blackheads and mild acne. Start 2-3 times a week, then more often if your skin is comfortable. It can dry the skin, so use moisturizer. Ask a doctor before using it in pregnancy or on a child.' },
  { id: 'glycolic', test: /glycolic|lactic acid|\baha\b|exfoliat|peeling/, advice: 'Glycolic and lactic acid remove dead skin and smooth rough or dull skin. Use them at night, 1-2 times a week at first, never on broken or burning skin, and wear SPF 30+ in the day because they make skin more sensitive to the sun.' },
  { id: 'retinol', test: /retinol|retinal\b|retinoid/, advice: 'Retinol helps fine lines, uneven texture and acne marks. Use a pea-size amount on dry skin at night, 2 nights a week at first, with moisturizer. Mild dryness is common in the first weeks. Always wear SPF 30+ in the day. Do not use it when pregnant, trying for a baby or breastfeeding.' },
  { id: 'hyaluronic', test: /hyaluronic/, advice: 'Hyaluronic acid holds water in the skin and suits every skin type. Put it on slightly damp skin and cover it with moisturizer, or it can feel drying.' },
  { id: 'ceramide', test: /ceramide/, advice: 'Ceramides repair the skin barrier. They are a good choice for dry, sensitive or over-treated skin, and for eczema-prone skin, once or twice a day.' },
  { id: 'azelaic', test: /azelaic/, advice: 'Azelaic acid helps acne, redness and dark marks, and is gentle enough for many sensitive skins. Use a thin layer once a day, then twice if comfortable. A little tingling at first is normal. Results take 8-12 weeks.' },
  { id: 'arbutin', test: /arbutin|kojic/, advice: 'Alpha arbutin and kojic acid slowly fade dark spots. Arbutin is the gentler one; kojic acid can irritate, so patch-test first. Neither works well without daily sunscreen. Expect 8-12 weeks.' },
  { id: 'benzoyl', test: /benzoyl/, advice: 'Benzoyl peroxide reduces the bacteria that drive acne. Low strengths (2.5-5%) work well with less dryness. It bleaches towels and clothes. Our pharmacist can tell you if it suits you.' },
  { id: 'centella', test: /centella|\bcica\b/, advice: 'Centella (cica) calms red, irritated skin and suits sensitive skin. It can be used every day with other products.' },
  { id: 'patch-test', test: /patch ?test/, advice: 'Patch test: put a small amount behind the ear or on the inner arm once a day for 2-3 days. If there is no redness, itching or swelling, try it on the face.' },
  { id: 'pores', test: /open pores?|large pores?|\bpores\b/, advice: 'Pores cannot close or disappear, but they can look smaller. Salicylic acid 2-3 times a week, niacinamide daily, a light moisturizer and sunscreen help the most.' },
]

/** Everyday health. No medicine doses here: the pharmacist gives those. */
export const HEALTH_TOPICS: SkinTopic[] = [
  { id: 'baby-rash', test: /^(?!.*(nappy|diaper|heat rash|prickly heat))(?=.*(baby|babies|newborn|infant|\d+[- ]?(day|week|month)s?[- ]old|\d+[- ]?(day|week|month)s?.{0,12}\b(son|daughter|girl|boy|child|kid)\b|\b(son|daughter|girl|boy|child|kid)\b.{0,15}\d+[- ]?(day|week|month)))(?=.*\brash|(?!.*(\bmy (own )?(face|skin|cheek|nose|chin|forehead|arm|leg|hand|back|neck)|after (my |the |having |giving |a )*(baby|birth|delivery)|since (my |the )*(baby|birth|delivery)|pregnan|breast-?feed|cradle cap|\bgums?\b)).*((?<!dark )(?<!black )(?<!brown )\bspots?\b|\bbumps?\b|pimple|\bacne\b|redness|\bred (skin|patch|mark|dot|face|cheek)|blister|hives|\bitch|दाना|\bdana\b))/s, advice: 'A rash on a baby can have many causes, so it is best to have it looked at. If the baby is under 3 months, show a doctor soon, before you put any cream on it. Until then, keep the skin clean, cool and dry, use soft cotton clothes, and do not use steroid creams, powder or home remedies. Go to a hospital now for a fever, blisters or pus, red or purple spots that do not fade when pressed, strong sleepiness, poor feeding or trouble breathing.' },
  { id: 'rash', test: /^(?!.*(nappy|diaper|heat rash|prickly heat|baby|babies|newborn|infant|\d+[- ]?(day|week|month)s?[- ]old)).*\brash/s, advice: 'A rash can come from an allergy, heat, an infection or a new product, so it is hard to know without seeing it. Stop any new product, wash gently with cool water, use only a plain fragrance-free moisturizer, do not scratch, and do not use steroid or mixed creams without advice. Our pharmacist can look at it. See a doctor for fever, blisters, pus, strong pain, fast spreading, or no improvement in a few days.' },
  { id: 'bite', test: /(dog|cat|monkey|animal|kukur).*(bit|bite|scratch|tok)|(bit|bite|bitten).*(dog|cat|monkey|animal)|कुकुर/, advice: 'For any animal bite or scratch, wash the wound with soap and running water for 15 minutes now, then go to a hospital the same day for rabies treatment. Do not wait for signs, because rabies cannot be treated once they start.' },
  { id: 'burn', test: /\bburn(t|ed)?\b.*(hand|water|oil|fire|finger|arm|leg|stove|steam)|(hot|boiling) (water|oil)|polyo|पोल्यो/, advice: 'For a small burn, hold it under cool running water for 20 minutes. Take off rings, then cover it with a clean cloth or cling film. Do not use ice, toothpaste or butter. Go to a hospital if it is bigger than the palm, on the face, hands or private parts, deep or white, or on a small child.' },
  { id: 'diarrhoea', test: /diarrh|loose motion|\bpakhala\b|jhada|पखाला|झाडा|vomit|\bbanta\b|वान्ता/, advice: 'The main danger is losing water. Take small sips of ORS often, keep eating light food, and keep breastfeeding a baby. See a doctor today for blood in the stool, very little urine, strong sleepiness, high fever, vomiting everything, a baby or an older person, or no improvement in 2 days.' },
  { id: 'fever', test: /fever|jwaro|joro|ज्वरो/, advice: 'For a fever, rest, drink plenty and wear light clothes. Our pharmacist can tell you the right fever medicine and amount. In dengue season do not take ibuprofen or aspirin unless a doctor says so. See a doctor if it passes 39.4°C, lasts more than 3 days, or comes with a stiff neck, rash, bleeding, confusion or strong stomach pain.' },
  { id: 'cold', test: /\bcough|\bcold\b(?! (cream|press|compress|water))|runny nose|sore throat|\brugha\b|\bkhoki\b|रुघा|खोकी/, advice: 'Most colds get better in 7-10 days. Rest, warm drinks, salt-water gargles and steam from a bowl kept away from children can help; honey is fine after age 1, never before. Antibiotics do not help a cold. See a doctor for breathing trouble, chest pain, blood, high fever, or a cough over 3 weeks.' },
  { id: 'headache', test: /headache|migraine|tauko dukh|टाउको दुख/, advice: 'For a common headache, drink water, eat something, rest in a dark room and take a break from screens. Our pharmacist can suggest a pain reliever that is safe for you. Go to a hospital for a sudden very strong headache, weakness on one side, trouble speaking, fever with a stiff neck, or a headache after a head injury.' },
  { id: 'acidity', test: /gastri|acidity|heartburn|indigestion|ग्यास्ट्रिक/, advice: 'For acidity, eat smaller meals, avoid spicy, fried and late-night food, limit tea, coffee, alcohol and smoking, and do not lie down for 2-3 hours after eating. Our pharmacist can suggest a suitable antacid. See a doctor for black stool, vomiting blood, weight loss, trouble swallowing, or symptoms for more than 2 weeks. Chest pain that spreads to the arm or jaw is an emergency: call 102.' },
  { id: 'period', test: /period (pain|cramp)|menstrua|mahinawari|महिनावारी/, advice: 'For period pain, a warm compress on the lower belly, light movement and rest often help. Our pharmacist can suggest a safe pain reliever. See a doctor if the pain stops you from daily life, the bleeding soaks a pad every hour, or the pain is new after age 25.' },
  { id: 'constipation', test: /constipat|kabjiyat|कब्जियत/, advice: 'For constipation, drink more water, eat fruit, vegetables and whole grains, and walk every day. Our pharmacist can suggest a gentle option. See a doctor for blood, strong pain, vomiting, weight loss, or no improvement in 2 weeks.' },
  { id: 'heat-rash', test: /heat rash|prickly heat|ghamauri|घमौरी/, advice: 'For heat rash, keep the skin cool and dry, wear loose cotton, take cool baths and avoid thick creams and oils. It usually settles in a few days. See a doctor if there is pus, pain or fever.' },
  { id: 'allergy', test: /hives|urticaria|allerg|एलर्जी/, advice: 'For an itchy allergic rash, stop the new food, medicine or product, use a cool compress, and keep to a plain fragrance-free moisturizer. Our pharmacist can suggest an anti-allergy medicine. Swelling of the face, lips or throat, or trouble breathing, is an emergency: call 102.' },
  { id: 'cradle-cap', test: /cradle cap/, advice: 'Cradle cap is harmless. Soften the scales with a little baby oil, wash with mild baby shampoo after 15 minutes, and brush gently with a soft brush. Do not pick it. See a doctor if it spreads, bleeds or smells.' },
  { id: 'teething', test: /teeth(ing)?\b.*(baby|month)|(baby|month).*teeth|teething/, advice: 'For teething, rub the gum with a clean finger and give a clean, cool (not frozen) teething ring. Wipe dribble and use a plain barrier cream on the chin. Avoid numbing gels. A real fever or diarrhoea is not caused by teething, so see a doctor for those.' },
  { id: 'diaper-size', test: /(diaper|nappy|napkin).*(size|fit|kg|which)|(size|which).*(diaper|nappy)/, advice: 'Choose diapers by weight, not age. A common guide: newborn up to 5 kg, S 4-8 kg, M 6-11 kg, L 9-14 kg, XL 12-17 kg. Brands differ, so check the pack. Red marks on the legs or leaks mean it is time for the next size.' },
  { id: 'cut', test: /(cut|wound|scrape).*(clean|care|treat|bleed|do)|\bghau\b|घाउ/, advice: 'For a small cut, wash your hands, press with a clean cloth until the bleeding stops, rinse with clean water, and cover it with a clean dressing changed every day. Go to a doctor if it is deep or wide, dirty, still bleeding after 10 minutes of pressure, or becomes red, hot or has pus. Ask about a tetanus injection.' },
]

const ALL_TOPICS = [...INGREDIENTS, ...HEALTH_TOPICS, ...SKIN_TOPICS]

/** A rash on a baby always gets the checked answer: an AI may name a cream before a doctor has seen the baby. */
export const isBabyRash = (question: string) => !(isParentsOwnSkin(question) && (!CHILD_WORDS.test(question.replace(AFTER_BIRTH, ' ')) || /\b(rash|spots?|pimples?|acne|bumps?|redness)\b.{0,12}\bmy (own )?(face|skin|neck|back|belly|hands?|legs?|arms?)\b/i.test(question))) && HEALTH_TOPICS.some(({ id, test }) => id === 'baby-rash' && test.test(question.toLowerCase()))

/** The built-in answer: the pregnancy warning first when it applies, then at most two topics. */
export function skinAdvice(question: string, nepali = false) {
  const text = question.toLowerCase()
  // "Can I use niacinamide with vitamin C?" names two ingredients: the answer is how they go together.
  const pair = INGREDIENTS.filter(({ id, test }) => !['together', 'patch-test', 'pores'].includes(id) && test.test(text)).length > 1
  // Advice for adult skin, such as acne or dark spot care, must not follow the baby rash answer.
  const babyRash = isBabyRash(text)
  const ownSkin = isParentsOwnSkin(text)
  const found = ALL_TOPICS.filter(({ id, test }) => babyRash ? id === 'baby-rash' : (test.test(text) && !(ownSkin && (id === 'baby' || id === 'baby-rash'))) || (pair && id === 'together'))
  // A new mother may be breastfeeding: she reads that warning first, and not how to use retinol.
  if (ownSkin && !found.some(({ test }) => test === PREGNANCY)) found.push(...ALL_TOPICS.filter(({ test }) => test === PREGNANCY))
  const careful = found.some(({ test }) => test === PREGNANCY)
  found.sort((a, b) => Number(b.test === PREGNANCY) - Number(a.test === PREGNANCY))
  return found.filter(({ id }) => !(careful && (id === 'retinol' || id === 'lines'))).slice(0, 2).map(({ id, advice }) => (nepali && NEPALI_ADVICE[id]) || advice).join('\n\n')
}

/** What the question is about, in English words, such as "hair fall". */
export function skinTopics(question: string) {
  const text = question.toLowerCase()
  const ownSkin = isParentsOwnSkin(text)
  return ALL_TOPICS.filter(({ id, test }) => test.test(text) && id !== 'pregnancy' && !(ownSkin && (id === 'baby' || id === 'baby-rash'))).slice(0, 3).map(({ id }) => id.replace(/-/g, ' '))
}

/** The topics that fit this conversation are given to the AI as its reference. */
export function skinNotes(conversation: string) {
  const text = conversation.toLowerCase()
  const ownSkin = isParentsOwnSkin(text)
  return ALL_TOPICS.filter(({ id, test }) => test.test(text) && !(ownSkin && (id === 'baby' || id === 'baby-rash'))).sort((a, b) => Number(b.test === PREGNANCY) - Number(a.test === PREGNANCY)).slice(0, 7).map(({ advice }) => `- ${advice}`).join('\n')
}

export const EXPERT_RULES = `SKIN AND PRODUCT EXPERT
Act like an experienced skin care consultant with general dermatology knowledge.
1. Understand first. If it changes your advice, ask at most 2 short questions: skin type, main concern and how long, age, pregnancy or breastfeeding, allergies, products used now.
2. Explain simply what the problem could be ("this can be...", never a certain diagnosis) and what helps.
3. Give a morning and night routine when useful: cleanser, treatment, moisturizer, sunscreen. Say how often to use each, and how long until results.
4. When products would help, choose them from CATALOGUE RESULTS and say why each one fits.
5. Say what to avoid, and when to see a doctor.
Safety knowledge:
- Start one new active at a time; patch-test for 2-3 days. Retinoids and exfoliating acids (AHA, BHA) go on different nights at first. Benzoyl peroxide bleaches cloth. Any active needs daily SPF 30+.
- Pregnancy, trying for a baby, breastfeeding: no retinoids and no hydroquinone; ask a doctor or the pharmacist before any treatment product.
- Steroid, hydroquinone, tretinoin, antibiotic and antifungal treatments need the pharmacist or a doctor. Never advise steroid creams for fairness or acne. Never give a dose.
- See a doctor soon: a mole that changes, bleeds or grows; a rash with fever; spreading redness, warmth or pus; blisters; anything near the eye; painful cysts or scars; a baby under 3 months with a rash or fever; no improvement after 6-8 weeks.
- You are an AI assistant, not a licensed doctor. Say so if asked, or when the problem sounds serious. Never claim to be a dermatologist and never say you examined the skin.
Product questions: use the catalogue details for what it is, who it suits, how to use it, size and price. When comparing, say which suits which skin. You may explain what a common ingredient does, but if a detail is not listed, say to check the pack or ask the team.`
