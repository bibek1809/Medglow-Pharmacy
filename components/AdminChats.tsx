'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUp, Check, CheckCheck, FileText, Phone, Send, ShoppingBag, TriangleAlert, X } from 'lucide-react'
import Link from '@/components/AppLink'
import OrderForm from '@/components/AdminOrderForm'
import { AdminEmpty } from '@/components/AdminShell'
import { TikTokIcon } from '@/components/BrandIcons'
import ChannelTag from '@/components/ChannelIcon'
import { adminFetch, errorText } from '@/lib/admin-client'
import { answerUntil, CHANNEL_NAMES, CHAT_CHANNELS, CHAT_DAYS, chatName, tooLong, type Chat, type ChatChannel, type ChatMessage } from '@/lib/chat-types'

type Answer = { chats: Chat[]; chat: Chat | null; messages: ChatMessage[]; me: string; admin: boolean; ready: Record<ChatChannel, boolean> }
type View = 'wait' | 'mine' | 'open' | 'order' | 'done'
const VIEWS: [View, string][] = [['wait', 'To answer'], ['mine', 'Mine'], ['open', 'All open'], ['order', 'Order taken'], ['done', 'Finished']]

const clock = (at: string) => new Date(at).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
const dayOf = (at: string) => new Date(at).toDateString()
function dayName(at: string) {
  const today = new Date(), day = new Date(at)
  if (day.toDateString() === today.toDateString()) return 'Today'
  if (day.toDateString() === new Date(today.getTime() - 86_400_000).toDateString()) return 'Yesterday'
  return day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}
const shortTime = (at: string) => (dayName(at) === 'Today' ? clock(at) : dayName(at))
const isNew = (chat: Chat) => chat.last_from === 'customer' && chat.last_customer_at > chat.seen_at

/** Web addresses in a message become links. */
function Words({ text }: { text: string }) {
  return <p className="whitespace-pre-wrap break-words">{text.split(/(https?:\/\/[^\s<>"]+)/g).map((part, index) => (index % 2 ? <a key={index} href={part} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline underline-offset-2">{part}</a> : part))}</p>
}

function Media({ message }: { message: ChatMessage }) {
  const [gone, setGone] = useState(false)
  const address = `/api/admin/chats/media?id=${message.id}`, lost = () => setGone(true)
  if (gone) return <p className="italic opacity-80">This {message.kind === 'image' ? 'photo' : message.kind === 'audio' ? 'voice message' : message.kind} cannot be opened here any more. Look in the app.</p>
  if (message.kind === 'image') return <a href={address} target="_blank" rel="noopener"><img src={address} alt="Photo from the chat" onError={lost} className="max-h-72 min-h-16 w-auto max-w-full rounded-lg bg-white object-contain" /></a>
  if (message.kind === 'audio') return <audio controls preload="none" src={address} onError={lost} className="w-60 max-w-full" />
  if (message.kind === 'video') return <video controls preload="none" src={address} onError={lost} className="max-h-72 max-w-full rounded-lg bg-black" />
  return <a href={address} target="_blank" rel="noopener" className="flex items-center gap-2 underline underline-offset-2"><FileText className="size-5 shrink-0" aria-hidden="true" />{message.media?.name || 'Open the file'}</a>
}

/** Shows by itself when the team has made an order with the details of the customer. Nobody can set it by hand. */
const OrderTaken = () => <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-medium text-violet-900"><ShoppingBag className="size-3.5" aria-hidden="true" />Order taken</span>

const SENT: Record<string, string> = { sending: 'Sending…', sent: 'Sent', delivered: 'Arrived', read: 'Read', failed: 'Not sent' }

export default function AdminChats({ first = '' }: { first?: string }) {
  const [data, setData] = useState<Answer | null>(null)
  const [view, setView] = useState<View>('wait')
  const [channel, setChannel] = useState<ChatChannel | ''>('')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState(first)
  const [drafts, setDrafts] = useState<Record<string, string>>({}) // half-written answers stay with their chat
  const [ordering, setOrdering] = useState(false)
  const [tiktok, setTiktok] = useState(false) // writing down an order from the TikTok app
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const turn = useRef(0), end = useRef<HTMLDivElement>(null), panel = useRef<HTMLElement>(null), form = useRef<HTMLDivElement>(null), moved = useRef(0)
  const status = view === 'done' ? 'done' : 'open'

  const load = useCallback(async () => {
    const mine = ++turn.current // a slow answer for another chat must not replace the one on screen
    try {
      const fresh = await adminFetch<Answer>(`/api/admin/chats?status=${status}${openId ? `&open=${openId}` : ''}`)
      if (mine === turn.current) { setData(fresh); setError('') }
    } catch (problem) { if (mine === turn.current) setError(errorText(problem)) }
  }, [status, openId])

  // New messages show up by themselves: quickly while somebody works here, slowly when nobody looks, to save the free limits of the server.
  useEffect(() => {
    let timer = 0
    moved.current = Date.now()
    const next = () => { timer = window.setTimeout(async () => { await load(); next() }, document.hidden || Date.now() - moved.current > 5 * 60_000 ? 60_000 : 10_000) }
    const awake = () => { const slept = Date.now() - moved.current > 5 * 60_000; moved.current = Date.now(); if (slept && !document.hidden) { window.clearTimeout(timer); load(); next() } }
    const shown = () => { if (!document.hidden) { moved.current = Date.now(); window.clearTimeout(timer); load(); next() } }
    load(); next()
    window.addEventListener('pointermove', awake); window.addEventListener('keydown', awake); window.addEventListener('touchstart', awake, { passive: true }); document.addEventListener('visibilitychange', shown)
    return () => { window.clearTimeout(timer); window.removeEventListener('pointermove', awake); window.removeEventListener('keydown', awake); window.removeEventListener('touchstart', awake); document.removeEventListener('visibilitychange', shown) }
  }, [load])

  const all = data?.chats || [], waiting = status === 'open' ? all.filter((item) => item.last_from === 'customer') : null
  const waitingCount = waiting?.length
  // The number in the tab of the browser, also while another tab is open.
  useEffect(() => {
    if (waitingCount === undefined) return
    const title = document.title.replace(/^\(\d+\) /, '')
    document.title = waitingCount ? `(${waitingCount}) ${title}` : title
    return () => { document.title = title }
  }, [waitingCount])

  const chat = data?.chat?.id === openId ? data.chat : all.find((item) => item.id === openId) || null
  const messages = data?.chat?.id === openId ? data.messages : null
  const lastId = messages?.at(-1)?.id
  useEffect(() => { end.current?.scrollTo({ top: end.current.scrollHeight }) }, [lastId, openId, ordering])
  // On a phone the chat and the order are one below the other: go to the one that was opened.
  const chatThere = !!chat
  useEffect(() => { if (chatThere && window.innerWidth < 1024) panel.current?.scrollIntoView({ block: 'start' }) }, [openId, chatThere])
  useEffect(() => { if (ordering && window.innerWidth < 1180) form.current?.scrollIntoView({ block: 'start' }) }, [ordering])
  const unseen = !!chat && !!messages && isNew(chat)
  useEffect(() => {
    if (unseen && !document.hidden) adminFetch('/api/admin/chats', { method: 'PATCH', body: { id: openId, action: 'seen' } }).then(load).catch(() => undefined)
  }, [unseen, lastId, openId, load])

  const words = search.trim().toLowerCase()
  const shown = all.filter((item) => (view === 'wait' ? item.last_from === 'customer' || item.id === openId : view === 'mine' ? item.assigned_to === data?.me : view !== 'order' || !!item.order_number)
    && (!channel || item.channel === channel) && `${chatName(item)} ${item.contact_phone} ${item.last_text}`.toLowerCase().includes(words))

  function open(id: string) { setOpenId(id); setOrdering(false); setNotice(''); setError('') }
  async function act(action: string, after = '') {
    if (!chat) return
    setBusy(true)
    let problem = ''
    try { await adminFetch('/api/admin/chats', { method: 'PATCH', body: { id: chat.id, action, from: chat.assigned_to || '' } }); setNotice(after); if (action === 'done') setOpenId('') } catch (failure) { problem = errorText(failure) }
    await load(); if (problem) setError(problem)
    setBusy(false)
  }

  const draft = drafts[openId] || ''
  const write = (text: string) => setDrafts((now) => ({ ...now, [openId]: text }))
  async function send() {
    if (!chat || busy || !draft.trim()) return
    if (tooLong(chat.channel, draft.trim())) { setError('This message is too long. Please send it in two parts.'); return }
    setBusy(true); setNotice('')
    const to = chat.id
    let problem = ''
    try {
      const { error: refused } = await adminFetch<{ error?: string }>('/api/admin/chats', { method: 'POST', body: { id: crypto.randomUUID(), chatId: to, text: draft } })
      if (refused) problem = refused
      else { setDrafts((now) => ({ ...now, [to]: '' })); setNotice('') }
    } catch (failure) { problem = errorText(failure) }
    await load(); if (problem) setError(problem)
    setBusy(false)
  }

  const missing = data ? CHAT_CHANNELS.filter((item) => !data.ready[item]) : []
  const late = !!chat && answerUntil(chat) <= Date.now()
  const others = !!chat?.assigned_to && chat.assigned_to !== data?.me
  const hoursLeft = chat ? Math.ceil((answerUntil(chat) - Date.now()) / 3_600_000) : 0

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight">Social media</h1>
        <div className="flex flex-wrap gap-2"><a href="https://www.tiktok.com/messages" target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-small"><TikTokIcon className="size-4" />Open TikTok</a>
        <button type="button" aria-expanded={tiktok} onClick={() => { setTiktok(!tiktok); setNotice('') }} className="btn btn-outline btn-small"><ShoppingBag className="size-4" aria-hidden="true" />TikTok order</button></div>
      </div>
      {tiktok && <OrderForm from="tiktok" accepted={!!data?.admin} onClose={() => setTiktok(false)} onSaved={(done) => { setTiktok(false); setOpenId(''); setNotice(done) }} />}
      {error && <p role="alert" className="note-error mb-3">{error}</p>}
      <p role="status" className={notice && !openId ? 'note-ok mb-3' : 'sr-only'}>{notice}</p>
      {missing.length > 0 && <p className="mb-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950">Not connected yet: {missing.map((item) => CHANNEL_NAMES[item]).join(', ')}. New messages from there do not show up here.</p>}
      <div className={`grid items-start gap-4 ${ordering ? 'min-[1180px]:grid-cols-2' : 'lg:grid-cols-[19rem_1fr]'}`}>

        <section aria-label="Chats" className={`min-w-0 ${chat ? 'hidden' : ''} ${ordering ? '' : 'lg:block'}`}>
          <div className="mb-3 flex flex-wrap gap-2">{VIEWS.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className="chip !min-h-9 !px-3 !py-1.5">{label}{id === 'wait' && !!waitingCount && ` ${waitingCount}`}</button>)}</div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <input type="search" aria-label="Search chats" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or words" className="field mt-0" />
            <select aria-label="Platform" value={channel} onChange={(event) => setChannel(event.target.value as ChatChannel | '')} className="field mt-0"><option value="">All platforms</option>{CHAT_CHANNELS.map((item) => <option key={item} value={item}>{CHANNEL_NAMES[item]}</option>)}</select>
          </div>
          {!data ? !error && <p className="text-muted-foreground">Loading…</p> : !shown.length ? <AdminEmpty>{all.length && (words || channel) ? 'No chats match.' : view === 'wait' ? 'Nobody is waiting for an answer.' : view === 'mine' ? 'You have not taken a chat yet.' : view === 'order' ? 'No order was taken from a chat yet.' : view === 'done' ? 'No finished chats.' : 'No chats yet.'}</AdminEmpty> : (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card lg:max-h-[calc(100dvh-20rem)] lg:min-h-64 lg:overflow-y-auto">
              {shown.map((item) => (
                <li key={item.id}>
                  <button type="button" aria-current={item.id === openId ? 'true' : undefined} onClick={() => open(item.id)} className={`block w-full px-4 py-3 text-left transition-colors ${item.id === openId ? 'bg-secondary' : 'hover:bg-muted'}`}>
                    <span className="flex items-baseline justify-between gap-2"><span className={`truncate ${isNew(item) ? 'font-bold' : 'font-medium'}`}>{chatName(item)}</span><span className="shrink-0 text-xs text-muted-foreground">{shortTime(item.last_message_at)}</span></span>
                    <span className={`mt-0.5 block truncate text-sm ${isNew(item) ? 'font-semibold' : 'text-muted-foreground'}`}>{item.last_from === 'team' && 'You: '}{item.last_text}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><ChannelTag channel={item.channel} />{item.order_number && <OrderTaken />}<span className="truncate">{item.assigned_to ? (item.assigned_to === data.me ? 'Yours' : item.assigned_name) : 'Nobody yet'}</span>{isNew(item) && <span className="ml-auto shrink-0 rounded-full bg-accent px-2 py-0.5 font-semibold text-accent-foreground">New</span>}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Chats are erased {CHAT_DAYS} days after the last message.</p>
        </section>

        {!chat ? <div className={ordering ? '' : 'hidden lg:block'}><AdminEmpty>{openId && data ? 'This chat was erased.' : 'Choose a chat.'}</AdminEmpty></div> : (
          <section ref={panel} aria-label={`Chat with ${chatName(chat)}`} className={`flex min-h-[24rem] min-w-0 scroll-mt-3 flex-col overflow-hidden rounded-2xl border border-border bg-card ${ordering ? 'h-[70dvh] min-[1180px]:sticky min-[1180px]:top-4 min-[1180px]:h-[calc(100dvh-8rem)]' : 'h-[calc(100dvh-2rem)] lg:h-[calc(100dvh-8rem)]'}`}>
            <header className="border-b border-border p-3 sm:p-4">
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Back to all chats" onClick={() => open('')} className={`-ml-1 flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted ${ordering ? '' : 'lg:hidden'}`}><ArrowLeft className="size-5" /></button>
                <div className="min-w-0 flex-1"><h2 className="truncate font-semibold">{chatName(chat)}</h2><p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground"><ChannelTag channel={chat.channel} />{chat.order_number && <OrderTaken />}{chat.contact_phone && <a href={`tel:+${chat.contact_phone}`} className="inline-flex items-center gap-1 hover:text-primary"><Phone className="size-3.5" aria-hidden="true" />+{chat.contact_phone}</a>}</p></div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {!chat.assigned_to ? <button type="button" disabled={busy} onClick={() => act('take', 'This chat is yours now.')} className="btn btn-primary btn-small">Take this chat</button>
                  : others ? <><span className="text-sm">{chat.assigned_name} answers.</span><button type="button" disabled={busy} onClick={() => act('take', 'This chat is yours now.')} className="btn btn-outline btn-small">Take over</button></>
                  : <button type="button" disabled={busy} onClick={() => act('release', 'Anybody in the team can take this chat now.')} className="btn btn-outline btn-small">Give back</button>}
                <button type="button" disabled={others && !data?.admin} onClick={() => setOrdering(!ordering)} aria-expanded={ordering} className={`btn btn-small ${chat.assigned_to && !others ? 'btn-primary' : 'btn-outline'}`}><ShoppingBag className="size-4" aria-hidden="true" />{chat.order_number ? 'New order' : 'Create order'}</button>
                {chat.status === 'done' ? <button type="button" disabled={busy} onClick={() => act('reopen', 'This chat is open again.')} className="btn btn-outline btn-small">Open again</button> : <button type="button" disabled={busy || (others && !data?.admin)} onClick={() => act('done', 'Finished. The chat opens again when the customer writes.')} className="btn btn-outline btn-small"><Check className="size-4" aria-hidden="true" />Finish</button>}
              </div>
            </header>

            <div ref={end} role="log" aria-label="Messages" tabIndex={0} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted p-3 text-sm sm:p-4">
              {!messages ? <p className="text-muted-foreground">Loading…</p> : messages.map((message, index) => {
                const day = !index || dayOf(messages[index - 1].sent_at) !== dayOf(message.sent_at) ? <p className="py-2 text-center text-xs font-medium text-muted-foreground">{dayName(message.sent_at)}</p> : null
                if (message.sender === 'note') return <div key={message.id}>{day}<p className="mx-auto w-fit max-w-full rounded-xl border border-border bg-card px-3.5 py-2 text-center">{message.kind === 'order' ? <>Order <Link href="/admin/orders" className="font-semibold text-primary underline underline-offset-2">{message.body}</Link> was created</> : message.body}<span className="ml-2 text-xs text-muted-foreground">{clock(message.sent_at)}</span></p></div>
                const ours = message.sender === 'team'
                return (
                  <div key={message.id}>{day}
                    <div className={`w-fit max-w-[85%] rounded-2xl px-3.5 py-2 leading-relaxed ${ours ? `ml-auto rounded-br-md ${message.status === 'failed' ? 'border border-red-300 bg-red-50 text-red-950' : 'bg-primary text-primary-foreground'}` : 'rounded-bl-md border border-border bg-card'}`}>
                      <span className="sr-only">{ours ? 'Our answer: ' : 'Customer: '}</span>
                      {message.kind === 'deleted' ? <p className="italic opacity-80">This message was deleted</p> : message.kind === 'other' ? <p className="italic opacity-80">{message.body || `This message can only be seen in the ${CHANNEL_NAMES[chat.channel]} app.`}</p> : <>{message.media && <Media message={message} />}{message.body && <Words text={message.body} />}</>}
                      <p className={`mt-1 flex flex-wrap items-center justify-end gap-x-1.5 text-xs ${ours ? 'opacity-90' : 'text-muted-foreground'}`}>{ours && <span>{message.sent_by || 'From the phone'} ·</span>}<span>{clock(message.sent_at)}</span>{ours && message.status && <span className="inline-flex items-center gap-1">{message.status === 'failed' ? <TriangleAlert className="size-3.5" aria-hidden="true" /> : ['delivered', 'read'].includes(message.status) ? <CheckCheck className="size-3.5" aria-hidden="true" /> : message.status === 'sent' ? <Check className="size-3.5" aria-hidden="true" /> : null}{SENT[message.status]}</span>}</p>
                      {message.error && <p className="mt-1 text-xs">{message.error}</p>}
                    </div>
                  </div>
                )
              })}
            </div>

            <footer className="border-t border-border p-3">
              {notice && <p className="note-ok mb-2 !p-2.5">{notice}</p>}
              {others ? <p className="text-sm text-muted-foreground">{chat.assigned_name} answers this customer. Press “Take over” if you want to answer.</p>
                : late ? <p className="text-sm text-muted-foreground">{CHANNEL_NAMES[chat.channel]} allows an answer only within 24 hours. {chat.contact_phone ? <>Please <a href={`tel:+${chat.contact_phone}`} className="font-medium text-primary underline underline-offset-2">call the customer</a>, or wait until they write again.</> : 'Please wait until the customer writes again.'}</p>
                : <form onSubmit={(event) => { event.preventDefault(); send() }}>
                  <div className="flex items-end gap-2">
                    <textarea aria-label="Your answer" rows={Math.min(6, Math.max(1, draft.split('\n').length, Math.ceil(draft.length / 60)))} value={draft} maxLength={4000} onChange={(event) => write(event.target.value)}
                      onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && window.matchMedia('(hover: hover)').matches) { event.preventDefault(); send() } }}
                      placeholder={`Answer on ${CHANNEL_NAMES[chat.channel]}`} className="field mt-0 min-h-11 resize-none" />
                    <button type="submit" disabled={busy || !draft.trim()} aria-label="Send" className="btn btn-primary !size-11 shrink-0 !p-0"><Send className="size-5" aria-hidden="true" /></button>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">{hoursLeft <= 6 ? `Only ${hoursLeft} hour${hoursLeft === 1 ? '' : 's'} left to answer. ` : ''}Medicines are sold only in the shop.</p>
                </form>}
            </footer>
          </section>
        )}

        {ordering && chat && <div ref={form} className="min-w-0 scroll-mt-3">
          <div className="mb-3 flex gap-2"><button type="button" onClick={() => panel.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })} className="btn btn-outline btn-small min-[1180px]:hidden"><ArrowUp className="size-4" aria-hidden="true" />Look at the chat</button>
          <button type="button" onClick={() => setOrdering(false)} className="btn btn-outline btn-small"><X className="size-4" aria-hidden="true" />Close the order</button></div>
          <OrderForm key={chat.id} chat={chat} accepted={!!data?.admin} onClose={() => setOrdering(false)} onSaved={(done, summary) => { setOrdering(false); setNotice(`${done}${late || others ? '' : ' Press Send, so that the customer can confirm it.'}`); if (summary) write(summary); panel.current?.scrollIntoView({ block: 'start' }); load() }} />
        </div>}
      </div>
    </>
  )
}
