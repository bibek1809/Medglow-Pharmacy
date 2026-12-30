// Where a courier can deliver: the branches of Nepal Can Move with the areas they cover, from the public list on
// nepalcanmove.com/locations (29 December 2026). It is a saved copy: the team adds new places and charges in Admin, Delivery places.
export type Place = [code: string, name: string, municipality: string, district: string, areas: string]

/** The customer's place is not in the list. The team finds out if a courier goes there. */
export const OTHER_PLACE = 'OTHER'
export const PLACES_URL = '/delivery-places.json'

/** What the team added on the delivery page. Charges are in rupees, by the code of the place. */
export type Delivery = { own: Place[]; charges: Record<string, number>; off: string[] }
export const NO_DELIVERY: Delivery = { own: [], charges: {}, off: [] }
export const FREE_DELIVERY_FROM = 20_000

/** The charges are Nepal Can Move's door delivery from Naya Thimi and Rs. 15 for the pickup at the shop (list of 30 December 2026). */
export const DELIVERY_PARTNER = 'Nepal Can Move'
/** What the partner takes for keeping a parcel, in rupees for every 7 days. */
export const HOLD_CHARGE = 50

/** The places a customer can choose, the ones of the shop first. */
export const openPlaces = (courier: Place[], { own, off }: Delivery) => [...own, ...courier].filter(([code]) => !off.includes(code))
/** null: nobody has written the charge yet, so the team tells it on the phone. */
export const chargeFor = ({ charges }: Delivery, code: string, subtotal: number) => (subtotal >= FREE_DELIVERY_FROM ? 0 : charges[code] ?? null)

export const placeName = ([, name, , district]: Place) => (name.toLowerCase().includes(district.toLowerCase()) ? name : `${name}, ${district}`)

/** An order keeps the address and the delivery place in one line. The team sees them apart, to check that they fit together. */
export const joinLocation = (address: string, place: string) => [address, place].filter(Boolean).join(' · ')
export const NOT_IN_LIST = 'place not in the courier list'
export function splitLocation(location: string) {
  const at = location.lastIndexOf(' · ')
  return at < 0 ? { address: location, place: '' } : { address: location.slice(0, at), place: location.slice(at + 3) }
}

/** Nepali place names have many spellings in English letters: Bhaktapur and Vaktapur, Baneshwor and Banesor. */
export const fold = (words: string) => words.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bktm\b/g, 'kathmandu').replace(/bh|v|w/g, 'b').replace(/ph/g, 'f').replace(/([cdgjkst])h/g, '$1').replace(/z/g, 'j').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/sb/g, 's').replace(/([a-z])\1+/g, '$1')
const NEAR_THE_SHOP = ['Bhaktapur', 'Kathmandu', 'Lalitpur', 'Kavre']

/** How well a name fits: 0 the same, 1 the same word in it, 2 it starts so, 3 a word starts so. -1 not at all. */
function fit(name: string, wanted: string) {
  const words = fold(name), whole = wanted.replaceAll(' ', '')
  if (words === wanted || words.replaceAll(' ', '') === whole) return 0
  if (` ${words} `.includes(` ${wanted} `)) return 1
  if (words.startsWith(wanted) || (whole.length > 4 && words.replaceAll(' ', '').startsWith(whole))) return 2
  return ` ${words}`.includes(` ${wanted}`) ? 3 : -1
}

/** The best places for what the customer typed, with the covered area that matched. */
export function findPlaces(places: Place[], typed: string, limit = 20): { place: Place; area: string }[] {
  const wanted = fold(typed)
  if (wanted.length < 2) return []
  const found = places.flatMap((place) => {
    const [, name, municipality, district, areas] = place
    let area = '', best = 9
    for (const item of areas.split(', ')) { const score = item ? fit(item, wanted) : -1; if (score >= 0 && score < best) { best = score; area = item } }
    const all = ` ${fold(`${name} ${municipality} ${district} ${areas}`)}`
    const scores = [[fit(name, wanted), 0], [fit(municipality, wanted), 0.5], [area ? best : -1, 0.6], [fit(district, wanted), 0.8], [wanted.split(' ').every((word) => all.includes(` ${word}`)) ? 5 : -1, 0]]
      .filter(([score]) => score >= 0).map(([score, extra]) => score + extra)
    if (!scores.length) return []
    const score = Math.min(...scores), near = NEAR_THE_SHOP.indexOf(district)
    return [{ place, area: score === best + 0.6 ? area : '', order: score + (near < 0 ? 0.09 : near / 100) }]
  })
  return found.sort((a, b) => a.order - b.order).slice(0, limit).map(({ place, area }) => ({ place, area }))
}
