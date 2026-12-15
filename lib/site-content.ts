import { cache } from 'react'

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

export const getBrandLogos = cache(async (): Promise<BrandLogo[]> => {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const { data, error } = await createAdminClient().from('brand_listing').select('id,name,logo_url,type').order('created_at')
    if (error || !data) return []
    return data.filter((brand) => (brand.type ?? 'brand') === 'brand' && brand.name && brand.logo_url).map(({ id, name, logo_url }) => ({ id: String(id), name: String(name), logo_url: String(logo_url) }))
  } catch {
    return []
  }
})
