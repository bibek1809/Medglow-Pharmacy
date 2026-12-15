'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Baby, Maximize2, MessageCircle, Minimize2, RotateCcw, Send, Sparkles, Sun, Truck, X } from 'lucide-react'
import { ASK_GLOWMAYA, type GlowMayaRequest } from '@/components/RoutineFinder'
import { siteConfig } from '@/lib/site-config'

type ChatProduct = { slug: string; name: string; price: string; image: string; inStock: boolean }
type Message = { id: string; text: string; isBot: boolean; products?: ChatProduct[] }

const PHONE = '+977 9763259854'
const STORAGE_KEY = 'medglow-chat'
const WELCOME: Message = { id: 'welcome', isBot: true, text: 'Namaste! I’m GlowMaya, the AI assistant at MedGlow. Ask me anything about skin, baby care, products or everyday health, in English or Nepali. I will explain it simply and show products that fit.' }
const QUICK = [
  { icon: Sparkles, text: 'Help me build a skincare routine' },
  { icon: Sun, text: 'Show me sunscreens under 1500' },
  { icon: Baby, text: 'How do I care for my newborn’s skin?' },
  { icon: Truck, text: 'How does delivery work?' },
  { icon: MessageCircle, text: 'Can I use niacinamide with vitamin C?' },
]

let counter = 0
function newId() { counter += 1; return `${Date.now()}-${counter}` }

// Only our own pages and these sites become links; any other address stays plain text.
const LINK = /(https:\/\/(?:wa\.me|maps\.app\.goo\.gl|www\.instagram\.com|www\.tiktok\.com)\/[^\s)]+|\/(?:shop(?:\/[a-z-]+|\?dept=(?:skincare|baby-care))?|brands(?:\/[a-z0-9-]+)?|track|camps|routine|services|videos|how-to-order|contact|career)(?![\w/-]))/g
function withLinks(text: string): ReactNode[] {
  return text.split(LINK).map((part, index) => {
    if (index % 2 === 0) return part
    const external = part.startsWith('https://')
    return <a key={index} href={part} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="break-all font-medium text-primary underline">{part}</a>
  })
}

export default function GlowMayaChatbot() {
  const [isOpen, setIsOpen] = useState(false)
  const [isMinimized, setIsMinimized] = useState(false)
  const [messages, setMessages] = useState<Message[]>([WELCOME])
  const [inputValue, setInputValue] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const logRef = useRef<HTMLDivElement>(null)

  // Keep the conversation while the customer moves between pages of this visit.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null')
      if (Array.isArray(saved) && saved.length && saved.every((item) => item && typeof item.text === 'string')) setMessages(saved)
    } catch { /* start fresh */ }
  }, [])
  useEffect(() => {
    if (messages.length > 1) { try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-30))) } catch { /* storage is off */ } }
    // Show the start of a new answer, not its end: long answers are read from the top.
    const box = logRef.current
    const last = box?.querySelector<HTMLElement>('[data-message]:last-of-type')
    if (box) box.scrollTo({ top: isTyping || !last ? box.scrollHeight : last.offsetTop - 64, behavior: 'smooth' })
  }, [messages, isTyping, isOpen])

  const send = async (value: string, routine?: GlowMayaRequest['routine']) => {
    const text = value.trim().slice(0, 1000)
    if (!text || isTyping) return
    const history = messages.filter((item) => item.id !== 'welcome').slice(-10).map((item) => ({
      role: item.isBot ? 'assistant' : 'user',
      content: item.products?.length ? `${item.text}\nProducts shown: ${item.products.map((product) => `${product.name} (${product.price})`).join('; ')}` : item.text,
    }))
    setMessages((previous) => [...previous, { id: newId(), text, isBot: false }])
    setInputValue('')
    setIsTyping(true)
    let answer: Message
    try {
      const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text, history, routine, page: window.location.pathname }) })
      const data = await response.json().catch(() => ({}))
      if (response.status === 429) answer = { id: newId(), isBot: true, text: 'You are sending messages very quickly. Please wait a minute and try again.' }
      else if (!response.ok || typeof data.reply !== 'string') throw new Error('No reply')
      else answer = { id: newId(), isBot: true, text: data.reply, products: Array.isArray(data.products) ? data.products : [] }
    } catch {
      answer = { id: newId(), isBot: true, text: `I can’t connect right now. Please message us on WhatsApp: ${PHONE}` }
    }
    setMessages((previous) => [...previous, answer])
    setIsTyping(false)
  }

  // The "Find my routine" section on the home page opens the chat with a ready question.
  const sendRef = useRef(send)
  sendRef.current = send
  useEffect(() => {
    const onAsk = (event: Event) => {
      const request = (event as CustomEvent<GlowMayaRequest>).detail
      setIsOpen(true); setIsMinimized(false)
      if (request?.text) sendRef.current(request.text, request.routine)
    }
    window.addEventListener(ASK_GLOWMAYA, onAsk)
    return () => window.removeEventListener(ASK_GLOWMAYA, onAsk)
  }, [])

  const submit = (event: FormEvent) => { event.preventDefault(); send(inputValue) }
  const restart = () => { try { sessionStorage.removeItem(STORAGE_KEY) } catch { /* storage is off */ } setMessages([WELCOME]) }

  return (
    <>
      <button type="button" onClick={() => setIsOpen((open) => !open)} aria-expanded={isOpen} aria-label="Chat with GlowMaya" className="fixed bottom-4 right-4 z-50 size-16 sm:right-6 overflow-hidden rounded-full border-4 border-white bg-secondary shadow-xl shadow-primary/30 transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring">
        <img src="/glowmaya.webp" alt="" className="size-full object-cover" />
      </button>
      {isOpen && (
        <section aria-label="GlowMaya chat" className={`fixed bottom-24 right-3 z-50 flex w-[min(94vw,400px)] flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl sm:right-6 ${isMinimized ? 'h-auto' : 'h-[min(620px,calc(100dvh-7rem))]'}`}>
          <header className="flex items-center justify-between bg-primary p-4 text-primary-foreground">
            <div className="flex min-w-0 items-center gap-3">
              <img src="/glowmaya.webp" alt="" className="size-11 rounded-full object-cover" />
              <div><h2 className="font-bold">GlowMaya</h2><p className="text-xs">AI assistant, MedGlow Pharmacy</p></div>
            </div>
            <div className="flex gap-1">
              {messages.length > 1 && <button type="button" onClick={restart} disabled={isTyping} className="p-2 disabled:opacity-40" aria-label="Start a new chat"><RotateCcw className="size-5" /></button>}
              <button type="button" onClick={() => setIsMinimized((value) => !value)} className="p-2" aria-label={isMinimized ? 'Maximize chat' : 'Minimize chat'}>{isMinimized ? <Maximize2 className="size-5" /> : <Minimize2 className="size-5" />}</button>
              <button type="button" onClick={() => setIsOpen(false)} className="p-2" aria-label="Close chat"><X className="size-5" /></button>
            </div>
          </header>
          {!isMinimized && (
            <>
              <div ref={logRef} className="relative flex-1 overflow-y-auto overscroll-contain bg-muted p-4">
                <div className="flex flex-col gap-3" role="log" aria-live="polite">
                  {messages.map((message) => (
                    <div key={message.id} data-message className={`flex flex-col gap-2 ${message.isBot ? 'items-start' : 'items-end'}`}>
                      <div className={`max-w-[88%] whitespace-pre-line break-words rounded-2xl p-3 text-sm leading-relaxed ${message.isBot ? 'rounded-tl-none border border-border bg-card' : 'rounded-tr-none bg-primary text-primary-foreground'}`}>{message.isBot ? withLinks(message.text) : message.text}</div>
                      {!!message.products?.length && (
                        <ul className="flex w-full flex-col gap-2">
                          {message.products.map((product) => (
                            <li key={product.slug}>
                              <a href={`/products/${encodeURIComponent(product.slug)}`} className="flex items-center gap-3 rounded-xl border border-border bg-card p-2 hover:border-primary">
                                {product.image ? <img src={product.image} alt="" loading="lazy" className="size-14 shrink-0 rounded-lg bg-white object-contain" /> : <span className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary"><Sparkles className="size-5" aria-hidden="true" /></span>}
                                <span className="min-w-0"><span className="line-clamp-2 text-sm font-medium">{product.name}</span><span className="text-xs text-muted-foreground">{product.price}{product.inStock ? '' : ' · Out of stock'}</span><span className="mt-0.5 block break-all text-xs font-medium text-primary underline">{siteConfig.url.replace('https://', '')}/products/{product.slug}</span></span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                  {isTyping && <p className="text-sm text-muted-foreground">GlowMaya is typing…</p>}
                  {messages.length === 1 && !isTyping && QUICK.map(({ icon: Icon, text }) => <button type="button" key={text} onClick={() => send(text)} className="flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2.5 text-left text-sm hover:border-primary hover:bg-secondary"><Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />{text}</button>)}
                </div>
              </div>
              <div className="border-t border-border bg-card p-4">
                <form onSubmit={submit} className="flex gap-2">
                  <input value={inputValue} onChange={(event) => setInputValue(event.target.value)} maxLength={1000} aria-label="Your message" placeholder="Ask about a product or your skin…" className="field mt-0 min-w-0 flex-1 rounded-full" />
                  <button type="submit" disabled={!inputValue.trim() || isTyping} className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-50" aria-label="Send message"><Send className="size-4" /></button>
                </form>
                <p className="mt-2 text-center text-xs text-muted-foreground">AI guidance, not a doctor. <a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary underline"><MessageCircle className="size-3" aria-hidden="true" />Talk to our team</a></p>
              </div>
            </>
          )}
        </section>
      )}
    </>
  )
}
