import { getAdminUser, getViewer } from '@/lib/admin-auth'
import { isBlogCategory } from '@/lib/blog'
import { refreshWebsite } from '@/lib/refresh-website'
import { isTrustedMutationOrigin } from '@/lib/request-origin'
import { createAdminClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
const bad = (error: string, status = 400) => Response.json({ error }, { status })
const isId = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value)
const clean = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

function down(error: { code?: string; message: string }) {
  console.error('Admin blog request failed', error.code, error.message)
  if (error.code === '23505') return bad('Another post already has this title. Please change the title a little.', 409)
  return bad(error.code === '42P01' || error.code === 'PGRST205' ? 'Run the file 20261220000000_blog.sql in Supabase first.' : 'The database did not answer. Please try again.', 500)
}

async function refuse(request: Request) {
  if (!isTrustedMutationOrigin(request)) return bad('Untrusted request origin', 403)
  return (await getAdminUser()) ? null : bad('Admin access required', 403)
}

/** Checks a post from the form. Returns a message for the writer when something is missing. */
function readPost(input: Record<string, unknown> | null) {
  const title = clean(input?.title)
  const summary = clean(input?.summary)
  const body = clean(input?.body)
  const picture = clean(input?.picture)
  const source_name = clean(input?.source_name)
  const source_url = clean(input?.source_url)
  if (!title || title.length > 160) return 'Please write a title, up to 160 letters.'
  if (!body || body.length > 20000) return 'Please write the text, up to 20,000 letters.'
  if (summary.length > 300) return 'The short description can have up to 300 letters.'
  if (!isBlogCategory(input?.category)) return 'Please choose a category.'
  if (picture && (!picture.startsWith('/product-photo/') || picture.includes('..') || picture.length > 1000)) return 'Please choose the photo again.'
  if (source_url && (!/^https:\/\/[^\s"<>]+$/.test(source_url) || source_url.length > 500)) return 'The source link must start with https://'
  if (source_name.length > 160) return 'The source name is too long.'
  if (input?.category === 'news' && !source_url) return 'News needs a source link, so readers can check it.'
  return { title, summary, body, picture, source_name, source_url, category: input.category, is_published: input?.is_published === true }
}

export async function GET() {
  if (!(await getViewer())) return bad('Admin access required', 403)
  const { data, error } = await createAdminClient().from('blog_posts').select('*').order('published_at', { ascending: false }).limit(500)
  return error ? down(error) : Response.json({ posts: data })
}

export async function POST(request: Request) {
  const refused = await refuse(request)
  if (refused) return refused
  const post = readPost(await request.json().catch(() => null))
  if (typeof post === 'string') return bad(post)
  // A title in Nepali letters has no web address of its own, so it gets the date.
  const slug = post.title.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 90).replace(/^-|-$/g, '') || `post-${Date.now()}`
  const { error } = await createAdminClient().from('blog_posts').insert({ ...post, slug })
  if (error) return down(error)
  refreshWebsite()
  return Response.json({ success: true })
}

export async function PATCH(request: Request) {
  const refused = await refuse(request)
  if (refused) return refused
  const input = await request.json().catch(() => null)
  if (!isId(input?.id)) return bad('Missing post.')
  const post = readPost(input)
  if (typeof post === 'string') return bad(post)
  const db = createAdminClient()
  const { data: before, error: readError } = await db.from('blog_posts').select('is_published').eq('id', input.id).maybeSingle()
  if (readError) return down(readError)
  if (!before) return bad('Post not found.', 404)
  const now = new Date().toISOString()
  // The address stays the same, so shared links keep working. A draft gets today's date when it goes online.
  const { error } = await db.from('blog_posts').update({ ...post, updated_at: now, ...(post.is_published && !before.is_published ? { published_at: now } : {}) }).eq('id', input.id)
  if (error) return down(error)
  refreshWebsite()
  return Response.json({ success: true })
}

export async function DELETE(request: Request) {
  const refused = await refuse(request)
  if (refused) return refused
  const input = await request.json().catch(() => null)
  if (!isId(input?.id)) return bad('Missing post.')
  const { error } = await createAdminClient().from('blog_posts').delete().eq('id', input.id)
  if (error) return down(error)
  refreshWebsite()
  return Response.json({ success: true })
}
