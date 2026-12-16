'use client'

import Link from 'next/link'
import { useState } from 'react'
import { BookOpen, Newspaper, Scale, type LucideIcon } from 'lucide-react'
import { BLOG_CATEGORIES, blogDate, categoryName, type BlogCard, type BlogCategory } from '@/lib/blog'

const COVERS: Record<BlogCategory, { icon: LucideIcon; tone: string }> = {
  guide: { icon: BookOpen, tone: 'bg-primary text-white' },
  myth: { icon: Scale, tone: 'bg-accent text-accent-foreground' },
  news: { icon: Newspaper, tone: 'bg-night text-white' },
}

/** The photo of a post, or a plain coloured cover when it has none. */
export function BlogCover({ post, className = '' }: { post: Pick<BlogCard, 'picture' | 'category'>; className?: string }) {
  const { icon: Icon, tone } = COVERS[post.category] || COVERS.guide
  return <span className={`flex items-center justify-center overflow-hidden ${post.picture ? 'bg-white' : tone} ${className}`}>{post.picture ? <img src={post.picture} alt="" loading="lazy" className="size-full object-cover" /> : <Icon className="size-12" strokeWidth={1.4} aria-hidden="true" />}</span>
}

export function BlogCardItem({ post }: { post: BlogCard }) {
  return (
    <Link href={`/blog/${post.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition duration-300 hover:-translate-y-1 hover:border-primary">
      <BlogCover post={post} className="aspect-[16/8] w-full" />
      <span className="flex flex-1 flex-col p-5">
        <span className="text-sm text-muted-foreground">{categoryName(post.category)}</span>
        <span className="mt-1 text-xl font-semibold leading-snug group-hover:text-primary">{post.title}</span>
        <span className="mt-2 line-clamp-3 leading-relaxed text-muted-foreground">{post.summary}</span>
        <span className="mt-auto pt-4 text-sm text-muted-foreground">{blogDate(post.published_at)}, {post.minutes} min read</span>
      </span>
    </Link>
  )
}

export default function BlogList({ posts }: { posts: BlogCard[] }) {
  const [category, setCategory] = useState<BlogCategory | ''>('')
  const shown = posts.filter((post) => !category || post.category === category)
  return (
    <>
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={!category} onClick={() => setCategory('')} className="chip">All posts</button>
        {BLOG_CATEGORIES.map(({ id, name }) => <button key={id} type="button" aria-pressed={category === id} onClick={() => setCategory(id)} className="chip">{name}</button>)}
      </div>
      {shown.length ? <ul className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{shown.map((post) => <li key={post.id}><BlogCardItem post={post} /></li>)}</ul> : <p className="mt-7 text-muted-foreground">Nothing here yet. Please come back soon.</p>}
    </>
  )
}
