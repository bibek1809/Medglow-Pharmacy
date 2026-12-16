'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, Megaphone, X } from 'lucide-react'
import { LogoMark, WhatsAppIcon } from '@/components/BrandIcons'
import type { NewsItem } from '@/lib/site-content'
import { siteConfig } from '@/lib/site-config'

const SEEN_KEY = 'medglow-notices-seen'

/** Shop notices: one line at the top, and a pop-up that greets each visitor once a day, or again when there is a new notice. */
export default function NoticeBar({ news }: { news: NewsItem[] }) {
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [open, setOpen] = useState(false)
  const [broken, setBroken] = useState<string[]>([])
  const dialog = useRef<HTMLDialogElement>(null)
  const key = news.map((entry) => `${entry.id}:${entry.camp?.when || entry.news_title}`).join('|')

  const show = useCallback(() => {
    if (!dialog.current || dialog.current.open) return
    dialog.current.showModal()
    setOpen(true)
  }, [])

  useEffect(() => {
    if (!key) return
    const today = `${new Date().toDateString()}|${key}`
    try { if (localStorage.getItem(SEEN_KEY) === today) return } catch { return }
    const timer = window.setTimeout(() => {
      // Never cover the cart, the menu or the chat.
      if (document.querySelector('dialog[open]') || document.activeElement?.matches('input, textarea, select')) return
      try { localStorage.setItem(SEEN_KEY, today) } catch { /* storage is off */ }
      setIndex(0); show()
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [key, show])

  useEffect(() => {
    if (news.length < 2 || paused || open) return
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % news.length), 6000)
    return () => window.clearInterval(timer)
  }, [news.length, paused, open])

  const item = news[index % Math.max(1, news.length)]
  if (!item) return null
  const picture = item.picture_link && !broken.includes(item.id) ? item.picture_link : null
  const text = item.camp ? item.camp.text : item.headline && item.headline.trim() !== item.news_title.trim() ? item.headline : ''
  const move = (step: number) => setIndex((value) => (value + step + news.length) % news.length)
  const arrow = 'flex size-10 items-center justify-center rounded-full border border-border transition-colors hover:bg-secondary'
  return (
    <div className="bg-accent text-sm font-medium text-accent-foreground" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="wrap flex min-h-10 items-center justify-center gap-2.5 py-2 text-center">
        <Megaphone className="size-4 shrink-0" aria-hidden="true" />
        <p>{item.headline || item.news_title}</p>
        <button type="button" onClick={show} className="shrink-0 underline underline-offset-4">See more</button>
      </div>
      <dialog ref={dialog} aria-labelledby="notice-title" onClose={() => setOpen(false)} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }} className="notice m-auto max-h-[90dvh] w-[min(92vw,27rem)] overflow-y-auto rounded-3xl bg-card p-0 text-left text-base font-normal text-foreground shadow-2xl backdrop:bg-night/70 max-sm:mb-4">
        <div className="flex items-center gap-3 bg-night px-5 py-3.5 text-white">
          <LogoMark className="size-9 p-0.5" />
          <p className="flex-1 font-display font-semibold">{item.camp ? 'Health camp at MedGlow' : 'News from MedGlow'}</p>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close notice" className="-mr-2 flex size-10 items-center justify-center rounded-full transition-colors hover:bg-white/15"><X className="size-5" aria-hidden="true" /></button>
        </div>
        {picture && <img src={picture} alt="" onError={() => setBroken((list) => [...list, item.id])} className="max-h-[48dvh] w-full bg-muted object-contain" />}
        <div className="p-5 sm:p-6" aria-live="polite">
          <h2 id="notice-title" className="font-display text-xl font-semibold leading-snug tracking-[-0.01em]">{item.news_title}</h2>
          {item.camp && <div className="mt-3 space-y-2"><p className="flex gap-2.5 font-medium"><CalendarDays className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />{item.camp.when}</p><p className="flex gap-2.5 text-muted-foreground"><MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />{item.camp.place}</p></div>}
          {text && <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>}
          <div className="mt-5 flex items-center gap-2">
            {item.camp
              ? <a href={item.camp.href} className="btn btn-primary flex-1"><CalendarDays className="size-4" aria-hidden="true" />Book my place</a>
              : <a href={`${siteConfig.whatsapp}?text=${encodeURIComponent(`Hello MedGlow, I saw this notice: ${item.news_title}`)}`} target="_blank" rel="noopener noreferrer" className="btn btn-primary flex-1"><WhatsAppIcon className="size-4" />Ask about this</a>}
            {news.length > 1 && <>
              <button type="button" onClick={() => move(-1)} aria-label="Previous notice" className={arrow}><ChevronLeft className="size-5" aria-hidden="true" /></button>
              <span className="text-sm text-muted-foreground">{(index % news.length) + 1}/{news.length}</span>
              <button type="button" onClick={() => move(1)} aria-label="Next notice" className={arrow}><ChevronRight className="size-5" aria-hidden="true" /></button>
            </>}
          </div>
        </div>
      </dialog>
    </div>
  )
}
