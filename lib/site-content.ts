import { cache } from 'react'
import { getBlobPhotos } from '@/lib/blob-photos'
import { photoKey } from '@/lib/product-photos'

export type NewsItem = { id: string; news_title: string; picture_link: string | null; headline: string | null }
export type BrandLogo = { id: string; name: string; logo_url: string }

// The website must still open when the database is slow or not connected, so both return an empty list on problems.

export const getActiveNews = cache(async (): Promise<NewsItem[]> => {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const { data, error } = await createAdminClient().from('news').select('id,news_title,picture_link,headline').eq('is_active', true).order('created_at', { ascending: false }).limit(5)
    return error || !data ? [] : (data as NewsItem[])
  } catch {
    return []
  }
})

// Official logos from Wikimedia Commons, in public/logos/official. Cetaphil and Dove are CC BY-SA and credited on the home page.
const OFFICIAL_LOGOS = ['Himalaya', 'Cetaphil', 'Nivea', 'Dove', 'Bioderma', 'Dettol', 'Dorco']

/**
 * Brand logos, best source first: Admin -> Brands, then the "logos" folder in the Blob store
 * (logos/<brand name>.png), then the official logos that come with the website.
 */
export const getBrandLogos = cache(async (): Promise<BrandLogo[]> => {
  const [saved, photos] = await Promise.all([getSavedLogos(), getBlobPhotos()])
  const all = [
    ...saved,
    ...Object.values(photos?.logos || {}).map(({ url, file }) => ({ id: `blob-${file}`, name: file.replace(/[-_]+/g, ' ').replace(/(^|\s)\p{L}/gu, (letter) => letter.toUpperCase()), logo_url: url })),
    ...OFFICIAL_LOGOS.map((name) => ({ id: `official-${name}`, name, logo_url: `/logos/official/${name.toLowerCase()}.png` })),
  ]
  const seen = new Set<string>()
  return all.filter((logo) => { const key = photoKey(logo.name); return !seen.has(key) && seen.add(key) })
})

async function getSavedLogos(): Promise<BrandLogo[]> {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const { data, error } = await createAdminClient().from('brand_listing').select('id,name,logo_url,type').order('created_at')
    if (error || !data) return []
    return data
      // The first files in /logos were drawn look-alikes, not the real brand logos.
      .filter((brand) => (brand.type ?? 'brand') === 'brand' && brand.name && brand.logo_url && !/^\/logos\/[\w-]+\.png$/.test(String(brand.logo_url)))
      .map(({ id, name, logo_url }) => ({ id: String(id), name: String(name), logo_url: String(logo_url) }))
  } catch {
    return []
  }
}