import { cache } from 'react'
import { renewWithin, RETRY } from '@/lib/page-life'
import { photoKey } from '@/lib/product-photos'
import { getStoredPhotos } from '@/lib/stored-photos'

export type NewsItem = {
  id: string; news_title: string; picture_link: string | null; headline: string | null
  /** Only for a health camp: the pop-up shows when and where it is, with a button to book. */
  camp?: { when: string; place: string; text: string; href: string }
}
/** search: the word our products use, when it is not the brand's own name. */
export type BrandLogo = { id: string; name: string; logo_url: string; search?: string }

// The website must still open when the database is slow or not connected, so both return an empty list on problems.

export const getActiveNews = cache(async (): Promise<NewsItem[]> => {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const { data, error } = await createAdminClient().from('news').select('id,news_title,picture_link,headline').eq('is_active', true).order('created_at', { ascending: false }).limit(5)
    if (error || !data) throw new Error('no answer')
    return data as NewsItem[]
  } catch {
    await renewWithin(RETRY)
    return []
  }
})

// Real brand logos in public/logos/official: from each brand's own website, and from Wikimedia Commons for
// Himalaya, Cetaphil, Nivea, Dove, Bioderma, Dettol and Dorco. Cetaphil and Dove are CC BY-SA and credited on the home page.
const OFFICIAL_LOGOS: { name: string; file: string; search?: string }[] = [
  { name: 'CeraVe', file: 'cerave.svg' },
  { name: 'Cetaphil', file: 'cetaphil.png' },
  { name: 'Dot & Key', file: 'dot-key.svg' },
  { name: 'Minimalist', file: 'minimalist.png' },
  { name: 'Plum', file: 'plum.svg' },
  { name: 'The Derma Co', file: 'the-derma-co.png', search: 'Dermaco' },
  { name: 'Mamaearth', file: 'mamaearth.png' },
  { name: 'Pilgrim', file: 'pilgrim.png' },
  { name: 'Himalaya', file: 'himalaya.png' },
  { name: "Johnson's", file: 'johnsons.svg' },
  { name: 'Bioderma', file: 'bioderma.png', search: 'Sensibio' },
  { name: 'COSRX', file: 'cosrx.png' },
  { name: 'Beauty of Joseon', file: 'beauty-of-joseon.png', search: 'Boj' },
  { name: 'Anua', file: 'anua.png' },
  { name: 'SKIN1004', file: 'skin1004.png', search: 'Centella' },
  { name: 'The Ordinary', file: 'the-ordinary.svg', search: 'Ordinary' },
  { name: 'The Purest Solutions', file: 'purest.jpg', search: 'Purest' },
  { name: 'Fixderma', file: 'fixderma.svg' },
  { name: 'Wishcare', file: 'wishcare.png' },
  { name: 'Coxir', file: 'coxir.png' },
  { name: 'Ceuticoz', file: 'ceuticoz.jpg', search: 'Uvicoz' },
  { name: 'Tonymoly', file: 'tonymoly.png', search: 'Pureness' },
  { name: 'K-Secret', file: 'k-secret.png' },
  { name: 'Celimax', file: 'celimax.jpg' },
  { name: 'Laboratorios Babe', file: 'babe.svg', search: 'Babe' },
  { name: 'Malibu', file: 'malibu.svg' },
  { name: 'Nivea', file: 'nivea.png' },
  { name: 'Dove', file: 'dove.png' },
  { name: 'Dettol', file: 'dettol.png' },
  { name: 'Dorco', file: 'dorco.png' },
]

/**
 * Brand logos, best source first: Admin -> Brands, then the "logos" folder in the storage
 * (logos/<brand name>.png), then the official logos that come with the website.
 */
export const getBrandLogos = cache(async (): Promise<BrandLogo[]> => {
  const [saved, photos] = await Promise.all([getSavedLogos(), getStoredPhotos()])
  const all = [
    ...saved,
    ...Object.values(photos.logos).map(({ url, file }) => ({ id: `stored-${file}`, name: file.replace(/[-_]+/g, ' ').replace(/(^|\s)\p{L}/gu, (letter) => letter.toUpperCase()), logo_url: url })),
    ...OFFICIAL_LOGOS.map(({ name, file, search }) => ({ id: `official-${name}`, name, search, logo_url: `/logos/official/${file}` })),
  ]
  const seen = new Set<string>()
  return all.filter((logo) => { const key = photoKey(logo.name); return !seen.has(key) && seen.add(key) })
})

async function getSavedLogos(): Promise<BrandLogo[]> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const { data, error } = await createAdminClient().from('brand_listing').select('id,name,logo_url,type').order('created_at')
    if (error || !data) throw new Error('no answer')
    return data
      // The first files in /logos were drawn look-alikes, not the real brand logos.
      .filter((brand) => (brand.type ?? 'brand') === 'brand' && brand.name && brand.logo_url && !/^\/logos\/[\w-]+\.png$/.test(String(brand.logo_url)))
      .map(({ id, name, logo_url }) => ({ id: String(id), name: String(name), logo_url: String(logo_url) }))
  } catch {
    await renewWithin(RETRY)
    return []
  }
}