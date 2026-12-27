import { cache } from 'react'
import starterPosts from '@/data/blog-posts.json'
import { renewWithin, RETRY } from '@/lib/page-life'
import { blogPicture, readingMinutes, type BlogCard, type BlogPost } from '@/lib/blog'

const starters = starterPosts.map((post) => ({ ...post, id: post.slug, picture: '', is_published: true })) as BlogPost[]

/** Published posts, newest first. The first posts come with the website, for when the database does not answer. */
export const getBlogPosts = cache(async (): Promise<BlogPost[]> => {
  try {
    const { createAdminClient } = await import('@/lib/supabase/server')
    const { data, error } = await createAdminClient().from('blog_posts').select('id,slug,title,summary,body,category,picture,source_name,source_url,is_published,published_at').eq('is_published', true).lte('published_at', new Date().toISOString()).order('published_at', { ascending: false }).limit(300)
    if (error) throw new Error(error.message)
    return (data || []) as BlogPost[]
  } catch (error) {
    console.error('Blog posts could not be read from the database', error instanceof Error ? error.message : 'unknown error')
    await renewWithin(RETRY)
    return [...starters].sort((a, b) => b.published_at.localeCompare(a.published_at))
  }
})

export function toBlogCard({ body, ...post }: BlogPost): BlogCard {
  return { ...post, picture: blogPicture(post), minutes: readingMinutes(body) }
}
