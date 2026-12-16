/** Blog types and rules that the public pages, the admin page and the API share. */
export const BLOG_CATEGORIES = [
  { id: 'guide', name: 'Skin care guides' },
  { id: 'myth', name: 'Myth or truth' },
  { id: 'news', name: 'Skin news' },
] as const

export type BlogCategory = (typeof BLOG_CATEGORIES)[number]['id']
export type BlogPost = {
  id: string
  slug: string
  title: string
  summary: string
  body: string
  category: BlogCategory
  picture: string
  source_name: string
  source_url: string
  is_published: boolean
  published_at: string
}
export type BlogCard = Omit<BlogPost, 'body'> & { minutes: number }

export function isBlogCategory(value: unknown): value is BlogCategory {
  return BLOG_CATEGORIES.some(({ id }) => id === value)
}

export function categoryName(id: string) {
  return BLOG_CATEGORIES.find((item) => item.id === id)?.name || 'Blog'
}

/** Posts with their own photo in public/blog (free CC0 photos from StockSnap and rawpixel). */
const POST_PHOTOS = new Set([
  'dandruff-or-dry-scalp',
  'how-to-choose-a-sunscreen',
  'mercury-found-in-skin-lightening-creams',
  'new-skin-map-eczema-psoriasis',
  'new-sunscreen-filter-bemotrizinol',
  'skin-care-basics-four-steps',
  'skin-care-myths-and-the-truth',
  'sunscreen-myths-and-the-truth',
])
const CATEGORY_PHOTOS: Record<BlogCategory, string> = {
  guide: 'skin-care-basics-four-steps',
  myth: 'skin-care-myths-and-the-truth',
  news: 'new-skin-map-eczema-psoriasis',
}

/** The photo chosen in Admin, else the photo that belongs to the post, else the standard photo of its category. */
export function blogPicture(post: Pick<BlogPost, 'picture' | 'slug' | 'category'>) {
  return post.picture || `/blog/${POST_PHOTOS.has(post.slug) ? post.slug : CATEGORY_PHOTOS[post.category] || CATEGORY_PHOTOS.guide}.jpg`
}

export function blogDate(value: string) {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kathmandu' })
}

export function readingMinutes(body: string) {
  return Math.max(1, Math.round(body.split(/\s+/).length / 200))
}

export type BlogBlock = { kind: 'heading' | 'text'; text: string } | { kind: 'list'; items: string[] } | { kind: 'myth'; myth: string; truth: string }

/**
 * Posts are written as plain text, so no one needs to know HTML and nothing unsafe can get into the page:
 * "## " starts a heading, "- " a list line, "Myth:" and "Truth:" make a pair, and an empty line starts a new paragraph.
 */
export function parseBody(body: string): BlogBlock[] {
  const blocks: BlogBlock[] = []
  let open = false
  for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    const last = blocks[blocks.length - 1]
    if (!line) { open = false; continue }
    if (/^#{1,4}\s/.test(line)) { blocks.push({ kind: 'heading', text: line.replace(/^#+\s+/, '') }); open = false }
    else if (/^[-*•]\s/.test(line)) {
      const item = line.slice(1).trim()
      if (last?.kind === 'list') last.items.push(item)
      else blocks.push({ kind: 'list', items: [item] })
      open = false
    } else if (/^myth:/i.test(line)) { blocks.push({ kind: 'myth', myth: line.slice(5).trim(), truth: '' }); open = false }
    else if (/^truth:/i.test(line) && last?.kind === 'myth') { last.truth = line.slice(6).trim(); open = false }
    else if (open && last?.kind === 'text') last.text += ` ${line}`
    else { blocks.push({ kind: 'text', text: line }); open = true }
  }
  return blocks
}
