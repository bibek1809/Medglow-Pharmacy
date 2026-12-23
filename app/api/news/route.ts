import { createAdminClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('news')
    .select('id, news_title, picture_link, headline, is_active, created_at')
    .eq('is_active', true)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('News could not load', error.code, error.message)
    return Response.json({ error: 'News could not load.' }, { status: 500 })
  }

  return Response.json({ news: data }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } })
}
