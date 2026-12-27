import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import BlogBody from '@/components/BlogBody'
import { BlogCardItem } from '@/components/BlogList'
import { WhatsAppIcon } from '@/components/BrandIcons'
import SiteShell, { Breadcrumbs, JsonLd } from '@/components/SiteShell'
import { blogDate, blogPicture, categoryName, readingMinutes } from '@/lib/blog'
import { getBlogPosts, toBlogCard } from '@/lib/blog-posts'
import { breadcrumbSchema, pageMetadata } from '@/lib/seo'
import { siteConfig } from '@/lib/site-config'

export const revalidate = 604800 // a week, see lib/page-life.ts

type Props = { params: Promise<{ slug: string }> }

export function generateStaticParams() {
  return []
}

async function find(params: Props['params']) {
  const { slug } = await params
  const posts = await getBlogPosts()
  return { posts, post: posts.find((item) => item.slug === slug) }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { post } = await find(params)
  return post ? pageMetadata({ title: post.title, description: post.summary || post.body, path: `/blog/${post.slug}`, image: blogPicture(post) }) : { title: 'Page not found', robots: { index: false } }
}

export default async function BlogPostPage({ params }: Props) {
  const { posts, post } = await find(params)
  if (!post) notFound()
  const path = `/blog/${post.slug}`
  const more = posts.filter((item) => item.slug !== post.slug).sort((a, b) => Number(b.category === post.category) - Number(a.category === post.category)).slice(0, 3)
  const question = encodeURIComponent(`Namaste MedGlow Pharmacy, I read "${post.title}" and I have a question.`)
  return (
    <SiteShell>
      <JsonLd data={breadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }, { name: post.title, path }])} />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': post.category === 'news' ? 'NewsArticle' : 'Article', headline: post.title, description: post.summary, datePublished: post.published_at, url: `${siteConfig.url}${path}`, image: new URL(blogPicture(post), siteConfig.url).toString(), author: { '@id': `${siteConfig.url}/#pharmacy` }, publisher: { '@id': `${siteConfig.url}/#pharmacy` } }} />
      <article className="wrap py-8 sm:py-12">
        <Breadcrumbs steps={[{ name: 'Home', path: '/' }, { name: 'Blog', path: '/blog' }, { name: post.title }]} />
        <div className="mt-6 max-w-3xl">
          <p className="text-muted-foreground">{categoryName(post.category)}. {blogDate(post.published_at)}, {readingMinutes(post.body)} min read</p>
          <h1 className="display mt-2">{post.title}</h1>
          {post.summary && <p className="mt-4 text-xl leading-relaxed text-muted-foreground">{post.summary}</p>}
          <img src={blogPicture(post)} alt="" className="mt-7 max-h-[28rem] w-full rounded-2xl object-cover" />
          <div className="mt-8"><BlogBody body={post.body} /></div>
          {post.source_url && <p className="mt-8 border-t border-border pt-5 text-muted-foreground">Source: <a href={post.source_url} target="_blank" rel="noopener noreferrer" className="text-link">{post.source_name || 'Read the original'}</a></p>}
          <div className="mt-8 rounded-2xl bg-muted p-5 sm:p-6">
            <p className="leading-relaxed">This is general information. It does not replace a visit to a doctor. If a skin problem hurts, spreads or does not heal, please have it checked.</p>
            <a href={`${siteConfig.whatsapp}?text=${question}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-4"><WhatsAppIcon className="size-5" />Ask our pharmacist</a>
          </div>
        </div>
      </article>
      {more.length > 0 && <section className="border-t border-border bg-muted py-12" aria-labelledby="more-title"><div className="wrap"><h2 id="more-title" className="heading">Read next</h2><ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{more.map((item) => <li key={item.id}><BlogCardItem post={toBlogCard(item)} /></li>)}</ul></div></section>}
    </SiteShell>
  )
}
