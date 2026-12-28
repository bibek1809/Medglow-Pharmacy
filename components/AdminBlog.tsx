'use client'

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { AdminEmpty, AdminHeading } from '@/components/AdminShell'
import BlogBody from '@/components/BlogBody'
import PhotoField from '@/components/PhotoField'
import { adminFetch, errorText } from '@/lib/admin-client'
import { BLOG_CATEGORIES, blogDate, blogPicture, categoryName, type BlogCategory, type BlogPost } from '@/lib/blog'

type Draft = Omit<BlogPost, 'id' | 'slug' | 'published_at'> & { id?: string }
const EMPTY: Draft = { title: '', summary: '', body: '', category: 'guide', picture: '', source_name: '', source_url: '', is_published: true }

export default function AdminBlog() {
  const [posts, setPosts] = useState<BlogPost[] | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const top = useRef<HTMLDivElement>(null)

  const load = useCallback(() => adminFetch<{ posts: BlogPost[] }>('/api/admin/blog').then((data) => setPosts(data.posts || [])).catch((problem) => { setError(errorText(problem)); setPosts((value) => value || []) }), [])
  useEffect(() => { load() }, [load])

  const open = (post: Draft) => { setDraft(post); setPreview(false); setError(''); setDone(''); top.current?.scrollIntoView({ block: 'start' }) }
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((current) => current && { ...current, [key]: value })

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft) return
    setBusy(true); setError('')
    try {
      await adminFetch('/api/admin/blog', { method: draft.id ? 'PATCH' : 'POST', body: draft })
      setDone(draft.is_published ? 'Saved. People can read it on the website now.' : 'Saved as a draft. Only admins can see it.')
      setDraft(null)
      await load()
    } catch (problem) { setError(errorText(problem)) } finally { setBusy(false) }
  }
  const remove = async (post: BlogPost) => {
    if (!window.confirm(`Delete "${post.title}"? This cannot be undone.`)) return
    setError(''); setDone('')
    try { await adminFetch('/api/admin/blog', { method: 'DELETE', body: { id: post.id } }); setDone('Post deleted.'); await load() } catch (problem) { setError(errorText(problem)) }
  }

  return (
    <>
      <div ref={top} className="scroll-mt-6"><AdminHeading title="Blog" text="Write guides, myths and skin news for your customers.">{!draft && <button data-edit type="button" onClick={() => open(EMPTY)} className="btn btn-primary"><Plus className="size-4" aria-hidden="true" />Write a post</button>}</AdminHeading></div>
      {error && <p role="alert" className="note-error mb-4">{error}</p>}
      {done && <p role="status" className="note-ok mb-4">{done}</p>}

      {draft && (
        <form onSubmit={save} className="panel mb-8 space-y-5">
          <h2 className="text-lg font-semibold">{draft.id ? 'Change post' : 'New post'}</h2>
          <label className="label">Category<select value={draft.category} onChange={(event) => set('category', event.target.value as BlogCategory)} className="field">{BLOG_CATEGORIES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
          <label className="label">Title<input required maxLength={160} value={draft.title} onChange={(event) => set('title', event.target.value)} className="field" /></label>
          <label className="label">Short description<textarea rows={2} maxLength={300} value={draft.summary} onChange={(event) => set('summary', event.target.value)} className="field" /></label>
          <div>
            <label className="label">Text<textarea required rows={16} maxLength={20000} value={draft.body} onChange={(event) => set('body', event.target.value)} className="field" /></label>
            <div className="mt-2 rounded-xl bg-muted p-4 text-sm leading-relaxed text-muted-foreground">
              <p>Leave an empty line between paragraphs. At the start of a line you can also use:</p>
              <ul className="mt-1.5 space-y-0.5"><li><code className="text-foreground">## </code> for a heading</li><li><code className="text-foreground">- </code> for a list</li><li><code className="text-foreground">Myth:</code> and on the next line <code className="text-foreground">Truth:</code> for a myth box</li></ul>
            </div>
          </div>
          <PhotoField label="Photo (without one, the website shows a standard picture)" value={draft.picture} onChange={(url) => set('picture', url)} onError={setError} />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="label">Source name<input maxLength={160} placeholder="World Health Organization" value={draft.source_name} onChange={(event) => set('source_name', event.target.value)} className="field" /></label>
            <label className="label">Source link{draft.category === 'news' ? ' (needed for news)' : ''}<input type="url" required={draft.category === 'news'} maxLength={500} placeholder="https://" value={draft.source_url} onChange={(event) => set('source_url', event.target.value)} className="field" /></label>
          </div>
          <p className="text-sm text-muted-foreground">Write news in your own words and link to the source. Do not copy text or photos from other websites.</p>
          <label className="flex items-center gap-2.5 text-sm font-medium"><input type="checkbox" checked={draft.is_published} onChange={(event) => set('is_published', event.target.checked)} className="size-4 accent-primary" />Show on the website</label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save'}</button>
            <button type="button" onClick={() => setPreview(!preview)} aria-expanded={preview} className="btn btn-outline">{preview ? 'Hide preview' : 'Preview'}</button>
            <button type="button" onClick={() => setDraft(null)} className="btn btn-outline">Cancel</button>
          </div>
          {preview && <div className="border-t border-border pt-6"><h3 className="mb-5 text-3xl font-bold tracking-tight">{draft.title || 'No title yet'}</h3><BlogBody body={draft.body} /></div>}
        </form>
      )}

      {!posts ? <p className="text-muted-foreground">Loading…</p> : !posts.length ? <AdminEmpty>No posts yet.</AdminEmpty> : (
        <ul className="space-y-3">
          {posts.map((post) => (
            <li key={post.id} className="panel flex flex-wrap items-center justify-between gap-4 !p-4">
              <img src={blogPicture(post)} alt="" loading="lazy" className="h-14 w-24 shrink-0 rounded-lg object-cover" /><div className="min-w-0 flex-1 basis-56"><p className="font-semibold">{post.title}</p><p className="text-sm text-muted-foreground">{categoryName(post.category)} · {post.is_published ? blogDate(post.published_at) : 'Draft, not on the website'}</p></div>
              <div className="flex flex-wrap gap-2">
                {post.is_published && <a href={`/blog/${post.slug}`} target="_blank" rel="noopener" className="btn btn-outline btn-small"><ExternalLink className="size-4" aria-hidden="true" />Open</a>}
                <button data-edit type="button" onClick={() => open(post)} className="btn btn-outline btn-small"><Pencil className="size-4" aria-hidden="true" />Change</button>
                <button data-edit type="button" onClick={() => remove(post)} className="btn btn-danger btn-small"><Trash2 className="size-4" aria-hidden="true" />Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
