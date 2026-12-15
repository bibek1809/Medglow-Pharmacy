'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react'
import { AddToCart } from '@/components/CartButtons'
import { useCart } from '@/components/CartProvider'
import { formatNPR } from '@/lib/product-types'
import type { Pack, ShelfBay } from '@/lib/shelf'

const SHELF_HEIGHT = 1.8 // the picture /public/shelf/shelf.webp shows 1.8 units from top to bottom
const ROW_BOTTOM = ['53.2%', '9.4%'] // where products stand on the upper and the lower shelf
const SPEED = 24 // pixels each second
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The rows standing behind the front one. They move a little slower, so the shelf looks deep. */
function Behind({ pack, depth }: { pack: Pack; depth: 1 | 2 }) {
  const height = `calc(var(--shelf) * ${((pack.size / SHELF_HEIGHT) * (1 - depth * 0.04)).toFixed(4)})`
  const style = {
    height,
    bottom: `calc(var(--shelf) * ${depth * 0.026})`,
    left: `${depth * 4}%`,
    right: `${depth * -1}%`,
    backgroundImage: `url(${pack.photo})`,
    backgroundSize: `calc(${height} * ${(pack.width / pack.height).toFixed(4)}) 100%`,
    filter: `brightness(${depth === 1 ? 0.74 : 0.5})`,
    transform: `translateX(calc(var(--turn, 0) * ${depth * -1.6}rem))`,
  }
  return <span aria-hidden="true" className="absolute bg-[position:bottom] [background-repeat:space_no-repeat]" style={style} />
}

type Picked = { pack: Pack; source: HTMLElement }

/** The product flies from its place on the shelf into a pop-up, and goes back when the pop-up closes. */
function PickedProduct({ picked, onDone }: { picked: Picked; onDone: () => void }) {
  const { pack, source } = picked
  const { product } = pack
  const { openCart, count } = useCart()
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const photo = useRef<HTMLImageElement>(null)
  const flyer = useRef<HTMLImageElement>(null)
  const closing = useRef(false)

  /** Moves the flying picture between the shelf and the pop-up. */
  const fly = useCallback((back: boolean) => {
    const from = source.getBoundingClientRect()
    const to = photo.current?.getBoundingClientRect()
    const element = flyer.current
    if (!element || !to || calm()) return Promise.resolve()
    Object.assign(element.style, { left: `${to.left}px`, top: `${to.top}px`, width: `${to.width}px`, height: `${to.height}px`, opacity: '1' })
    const scale = from.height / to.height
    const x = from.left + from.width / 2 - to.left - to.width / 2
    const y = from.top + from.height / 2 - to.top - to.height / 2
    const at = (dx: number, dy: number, size: number, turn: number) => `perspective(900px) translate3d(${dx}px, ${dy}px, 0) scale(${size}) rotateY(${turn}deg)`
    const frames = [
      { transform: at(x, y, scale, 0), offset: 0, easing: 'ease-out' },
      { transform: at(x, y - from.height * 0.12, scale * 1.18, 0), offset: 0.28, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' },
      { transform: at(0, 0, 1, 0), offset: 1 },
    ]
    frames.splice(2, 0, { transform: at(x * 0.4, y * 0.35 - 20, scale + (1 - scale) * 0.62, x > 0 ? -28 : 28), offset: 0.66, easing: 'ease-out' })
    return element.animate(frames, { duration: back ? 460 : 760, direction: back ? 'reverse' : 'normal', fill: 'both' }).finished
  }, [source])

  useEffect(() => {
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current?.showModal()
    source.style.visibility = 'hidden'
    const image = photo.current
    if (image) image.style.opacity = '0'
    if (!calm()) panel.current?.animate([{ opacity: 0, transform: 'translateY(2rem) scale(0.96)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: 120, easing: EASE, fill: 'backwards' })
    // Measure the pop-up where it will end, not where its own animation starts.
    const moving = panel.current?.getAnimations?.()[0]
    if (moving) { moving.currentTime = 600; const flight = fly(false); moving.currentTime = 0; moving.play(); flight.then(land, land) } else land()
    function land() {
      if (image) image.style.opacity = ''
      if (flyer.current) flyer.current.style.opacity = '0'
    }
    return () => {
      document.body.style.overflow = overflow
      source.style.visibility = ''
    }
  }, [fly, source])

  const close = async (then?: () => void) => {
    if (closing.current) return
    closing.current = true
    if (!calm()) {
      const flight = fly(true)
      if (photo.current) photo.current.style.opacity = '0'
      panel.current?.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(1.5rem) scale(0.97)' }], { duration: 300, easing: 'ease-in', fill: 'forwards' })
      await flight.catch(() => undefined)
    }
    dialog.current?.close()
    onDone()
    then?.()
  }

  return (
    <dialog ref={dialog} aria-labelledby="picked-title" onCancel={(event) => { event.preventDefault(); close() }} onClose={() => { if (!closing.current) onDone() }} onClick={(event) => { if (event.target === event.currentTarget || (event.target as HTMLElement).dataset.outside) close() }} className="m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden bg-transparent p-0 text-foreground backdrop:bg-[#1c2529]/75 backdrop:backdrop-blur-[3px]">
      <div data-outside="1" className="flex h-full items-center justify-center p-4">
        <div ref={panel} className="relative grid max-h-full w-full max-w-3xl overflow-y-auto overscroll-contain rounded-3xl bg-card shadow-2xl sm:grid-cols-[1fr_1.15fr]">
          <div className="relative flex h-[14rem] items-end justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#8d9ca2_0%,#5d7079_48%,#46575e_100%)] pb-7 sm:h-auto sm:min-h-[27rem] sm:pb-12">
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-b from-[#aab4b8] to-[#8a979c] sm:h-20" />
            <span aria-hidden="true" className="absolute bottom-5 h-5 w-40 rounded-[50%] bg-black/45 blur-md sm:bottom-10" />
            <img ref={photo} src={pack.photo} alt={product.name} width={pack.width} height={pack.height} className="relative h-[11rem] w-auto max-w-[80%] object-contain object-bottom drop-shadow-xl sm:h-[21rem]" />
          </div>
          <div className="flex flex-col p-6 sm:p-8">
            <p className="text-sm text-muted-foreground">{product.brand}</p>
            <h2 id="picked-title" className="mt-1 text-balance font-display text-2xl font-semibold leading-tight tracking-[-0.02em]">{product.name}</h2>
            <p className="mt-3 text-2xl font-semibold text-primary">{formatNPR(product.price, product.currency)}</p>
            {pack.about && <p className="mt-4 leading-relaxed text-muted-foreground">{pack.about}</p>}
            {pack.howToUse && <p className="mt-3 leading-relaxed"><span className="font-semibold">How to use: </span>{pack.howToUse}</p>}
            <div className="mt-auto flex flex-wrap items-center gap-3 pt-6">
              <AddToCart product={product} large />
              {count > 0 && <button type="button" onClick={() => close(openCart)} className="btn btn-outline">Open cart ({count})</button>}
            </div>
            <Link href={`/products/${product.slug}`} className="text-link mt-4 self-start">See full details</Link>
          </div>
          <button type="button" onClick={() => close()} aria-label="Put it back and close" className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full bg-white/90 text-foreground shadow transition-colors hover:bg-white"><X className="size-5" aria-hidden="true" /></button>
        </div>
      </div>
      <img ref={flyer} src={pack.photo} alt="" className="pointer-events-none fixed z-10 max-w-none object-contain object-bottom opacity-0 drop-shadow-2xl [will-change:transform]" />
    </dialog>
  )
}

/** Real products from the shop on deep shelves. Walk along by dragging, and touch a product to take it off the shelf. */
export default function ShelfWalk({ bays }: { bays: ShelfBay[] }) {
  const view = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [paused, setPaused] = useState(false)
  const [picked, setPicked] = useState<Picked | null>(null)
  const walk = useRef({ at: 0, push: 0, goal: null as number | null, hold: false, hover: false, down: null as null | { x: number; at: number; last: number; time: number; moved: boolean } })
  const stopped = paused || picked !== null

  useEffect(() => {
    const frame = view.current
    const strip = track.current
    if (!frame || !strip) return
    const quiet = calm()
    const state = walk.current
    let request = 0
    let before = 0
    let shown = true
    const draw = (now: number) => {
      const seconds = Math.min(0.05, before ? (now - before) / 1000 : 0)
      before = now
      const half = strip.scrollWidth / 2
      if (!state.down) {
        if (state.goal !== null) {
          state.at += (state.goal - state.at) * Math.min(1, seconds * 5)
          if (Math.abs(state.goal - state.at) < 0.6) state.goal = null
        } else {
          state.at += state.push * seconds
          state.push *= Math.exp(-seconds * 2.6)
          if (!stopped && !quiet && !state.hover && !state.hold) state.at += SPEED * seconds
        }
      }
      if (half) {
        const wrapped = ((state.at % half) + half) % half
        if (state.goal !== null) state.goal += wrapped - state.at
        if (state.down) state.down.at += wrapped - state.at
        state.at = wrapped
      }
      strip.style.transform = `translate3d(${-state.at}px, 0, 0)`
      // Each section turns a little as it passes, so you can see what stands behind.
      const width = frame.clientWidth
      for (const bay of strip.querySelectorAll<HTMLElement>('[data-bay]')) {
        const middle = bay.offsetLeft + bay.offsetWidth / 2 - state.at
        if (middle > -bay.offsetWidth && middle < width + bay.offsetWidth) bay.style.setProperty('--turn', ((middle - width / 2) / width).toFixed(3))
      }
      request = shown ? requestAnimationFrame(draw) : 0
    }
    const observer = new IntersectionObserver(([entry]) => {
      shown = entry.isIntersecting
      if (shown && !request) { before = 0; request = requestAnimationFrame(draw) }
    })
    observer.observe(frame)
    request = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(request); observer.disconnect() }
  }, [stopped])

  // Now and then one product steps forward by itself, to show that it can be taken.
  useEffect(() => {
    if (stopped || calm()) return
    const timer = window.setInterval(() => {
      if (document.hidden || walk.current.down) return
      const width = view.current?.clientWidth || 0
      const near = [...(track.current?.querySelectorAll<HTMLElement>('[data-pack]') || [])].filter((item) => { const box = item.getBoundingClientRect(); return box.left > width * 0.08 && box.right < width * 0.92 && box.bottom > 0 && box.top < window.innerHeight })
      const one = near[Math.floor(Math.random() * near.length)]
      one?.animate([{ transform: 'none' }, { transform: 'translateY(-7%) scale(1.1)', offset: 0.45 }, { transform: 'none' }], { duration: 1300, easing: 'ease-in-out' })
    }, 2200)
    return () => window.clearInterval(timer)
  }, [stopped])

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return
    const state = walk.current
    state.goal = null; state.push = 0
    state.down = { x: event.clientX, at: state.at, last: event.clientX, time: event.timeStamp, moved: false }
  }
  const move = (event: PointerEvent) => {
    const state = walk.current
    if (!state.down) return
    const distance = event.clientX - state.down.x
    if (!state.down.moved && Math.abs(distance) < 7) return
    if (!state.down.moved) { state.down.moved = true; view.current?.setPointerCapture(event.pointerId) }
    const time = Math.max(1, event.timeStamp - state.down.time)
    state.push = state.push * 0.6 - ((event.clientX - state.down.last) / time) * 1000 * 0.4
    state.down.last = event.clientX; state.down.time = event.timeStamp
    state.at = state.down.at - distance
  }
  const dragged = useRef(false)
  const up = () => {
    dragged.current = Boolean(walk.current.down?.moved)
    walk.current.down = null
    window.setTimeout(() => { dragged.current = false }, 60)
  }
  const step = (direction: number) => {
    const bay = track.current?.querySelector<HTMLElement>('[data-bay]')
    if (bay) { walk.current.push = 0; walk.current.goal = (walk.current.goal ?? walk.current.at) + direction * bay.offsetWidth * 0.6 }
  }
  const take = (event: MouseEvent<HTMLAnchorElement>, pack: Pack) => {
    if (dragged.current) { event.preventDefault(); return }
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return // opens the product page in a new tab
    event.preventDefault()
    const packs = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-pack]')]
    const x = event.detail ? event.clientX : 0 // the keyboard takes the first one
    const source = packs.find((item) => { const box = item.getBoundingClientRect(); return x >= box.left && x <= box.right }) || packs[0]
    if (source) setPicked({ pack, source })
  }
  // Keyboard users: bring the product that has focus into view.
  const show = (element: HTMLElement) => {
    const frame = view.current
    if (!frame || !element.matches(':focus-visible')) return
    frame.scrollLeft = 0
    const box = element.getBoundingClientRect()
    walk.current.hold = true
    if (box.left < 24 || box.right > frame.clientWidth - 24) walk.current.goal = walk.current.at + box.left - frame.clientWidth / 2 + box.width / 2
  }
  if (!bays.length) return null

  const strip = (copy: boolean) => (
    <ul className="flex h-full shrink-0" aria-hidden={copy || undefined}>
      {bays.map((bay, bayIndex) => (
        <li key={bayIndex} data-bay className="relative aspect-video h-full shrink-0 bg-cover" style={{ backgroundImage: 'url(/shelf/shelf.webp)' }}>
          <Link href={bay.href} tabIndex={copy ? -1 : undefined} draggable={false} onClick={(event) => { if (dragged.current) event.preventDefault() }} className="absolute left-1/2 top-[1.2%] -translate-x-1/2 rounded-md bg-white px-3 py-0.5 text-xs font-semibold text-night shadow-sm hover:underline sm:px-4 sm:text-sm">{bay.title}</Link>
          {bay.rows.map((row, rowIndex) => (
            <ul key={rowIndex} className="absolute inset-x-[2.5%] flex items-end justify-evenly" style={{ bottom: ROW_BOTTOM[rowIndex] }}>
              {row.map((pack, packIndex) => (
                <li key={pack.product.slug} className="stock" style={{ animationDelay: `${(bayIndex % 2) * 260 + rowIndex * 130 + packIndex * 110}ms` }}>
                  <Link href={`/products/${pack.product.slug}`} tabIndex={copy ? -1 : undefined} draggable={false} onFocus={(event) => show(event.currentTarget)} onClick={(event) => take(event, pack)} aria-haspopup="dialog" aria-label={`${pack.product.name}, ${formatNPR(pack.product.price, pack.product.currency)}`} className="group relative flex items-end gap-[0.3rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
                    <Behind pack={pack} depth={2} />
                    <Behind pack={pack} depth={1} />
                    <span aria-hidden="true" className="absolute inset-x-[-3%] bottom-[-0.3rem] h-[0.7rem] rounded-[50%] bg-black/50 blur-[4px]" />
                    {Array.from({ length: pack.facings }, (_, index) => (
                      <img key={index} data-pack src={pack.photo} alt="" width={pack.width} height={pack.height} loading={!copy && bayIndex < 2 ? 'eager' : 'lazy'} draggable={false} className="relative w-auto max-w-none origin-bottom transition-transform duration-300 hover:-translate-y-1 hover:scale-110 motion-reduce:transform-none" style={{ height: `calc(var(--shelf) * ${(pack.size / SHELF_HEIGHT).toFixed(4)})` }} />
                    ))}
                    <span aria-hidden="true" className="absolute left-1/2 top-[calc(100%+var(--shelf)*0.022)] -translate-x-1/2 whitespace-nowrap rounded-[3px] bg-white px-1.5 py-px text-[0.68rem] font-semibold leading-4 text-night shadow sm:text-xs">{formatNPR(pack.product.price, pack.product.currency)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </li>
      ))}
    </ul>
  )
  const control = 'flex size-11 items-center justify-center rounded-full border border-white/40 text-white transition-colors hover:bg-white/15'
  return (
    <section aria-label="Our shelves" className="[--shelf:22rem] sm:[--shelf:26rem] lg:[--shelf:30rem]">
      <div className="wrap flex items-center justify-between gap-4 pb-4">
        <p className="text-sm text-white/85 sm:text-base">Touch a product to take it off the shelf.</p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => step(-1)} aria-label="Walk left" className={control}><ArrowLeft className="size-5" aria-hidden="true" /></button>
          <button type="button" onClick={() => setPaused((value) => !value)} aria-label={paused ? 'Start moving the shelf' : 'Stop moving the shelf'} className={`${control} motion-reduce:hidden`}>{paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}</button>
          <button type="button" onClick={() => step(1)} aria-label="Walk right" className={control}><ArrowRight className="size-5" aria-hidden="true" /></button>
        </div>
      </div>
      <div ref={view} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerEnter={(event) => { if (event.pointerType === 'mouse') walk.current.hover = true }} onPointerLeave={() => { walk.current.hover = false }} onBlur={() => { walk.current.hold = false }} className="relative cursor-grab touch-pan-y select-none overflow-hidden active:cursor-grabbing">
        <div ref={track} className="flex h-[var(--shelf)] w-max [will-change:transform]">{strip(false)}{strip(true)}</div>
      </div>
      {picked && <PickedProduct key={picked.pack.product.slug} picked={picked} onDone={() => setPicked(null)} />}
    </section>
  )
}
