'use client'

import Link from '@/components/AppLink'
import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from 'react'
import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react'
import { AddToCart } from '@/components/CartButtons'
import { LogoMark } from '@/components/BrandIcons'
import { useCart } from '@/components/CartProvider'
import Price from '@/components/Price'
import { SolidProduct, type Turn } from '@/components/SolidProduct'
import { bumpCart } from '@/lib/fly-to-cart'
import { formatNPR } from '@/lib/product-types'
import type { Pack, ShelfBay } from '@/lib/shelf'

const SHELF_HEIGHT = 1.8 // the picture /public/shelf/shelf.webp shows 1.8 units from top to bottom
const ROW_BOTTOM = ['53.2%', '9.4%'] // where products stand on the upper and the lower shelf
const SPEED = 24 // pixels each second
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const BEHIND = [3, 2, 1] // the last row is drawn first

/** The same product standing in a straight row behind the first one. Seen from a little above, each one shows only its top, so it never covers its neighbour. */
function Behind({ photo }: { photo: string }) {
  return BEHIND.map((depth) => (
    <span key={depth} aria-hidden="true" className="absolute inset-0 origin-bottom bg-[length:100%_100%]" style={{ backgroundImage: `url(${photo})`, filter: `brightness(${[1, 0.8, 0.62, 0.46][depth]})`, transform: `translateY(calc(var(--shelf) * ${(depth * -0.023).toFixed(3)})) scale(${1 - depth * 0.045})` }} />
  ))
}
type Picked = { pack: Pack; source: HTMLElement }

/** The product flies from its place on the shelf into a pop-up, and goes back when the pop-up closes. */
function PickedProduct({ picked, onDone }: { picked: Picked; onDone: () => void }) {
  const { pack, source } = picked
  const { product } = pack
  const { openCart, count } = useCart()
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const photo = useRef<HTMLSpanElement>(null)
  const flyer = useRef<HTMLSpanElement>(null)
  const turnPhoto = useRef<Turn>(null)
  const turnFlyer = useRef<Turn>(null)
  const pose = useRef({ yaw: 0, pitch: 0, landed: false, drag: null as null | { x: number; y: number; yaw: number; pitch: number } })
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
    const at = (dx: number, dy: number, size: number) => `translate3d(${dx}px, ${dy}px, 0) scale(${size})`
    const frames = [
      { transform: at(x, y, scale), offset: 0, easing: 'ease-out' },
      { transform: at(x, y - from.height * 0.12, scale * 1.18), offset: 0.28, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' },
      { transform: at(0, 0, 1), offset: 1 },
    ]
    frames.splice(2, 0, { transform: at(x * 0.4, y * 0.35 - 20, scale + (1 - scale) * 0.62), offset: 0.66, easing: 'ease-out' })
    const flight = element.animate(frames, { duration: back ? 460 : 760, direction: back ? 'reverse' : 'normal', fill: 'both' })
    // The body itself turns in the air, so its side and its top come into view.
    const { yaw, pitch } = pose.current
    const side = x > 0 ? -48 : 48
    const spin = () => {
      const progress = flight.effect?.getComputedTiming().progress ?? (back ? 0 : 1)
      const bow = Math.sin(Math.PI * Math.min(1, Math.max(0, (progress - 0.1) / 0.9)))
      turnFlyer.current?.(side * bow + yaw * progress, 12 * bow + pitch * progress)
      if (flight.playState === 'running') requestAnimationFrame(spin)
    }
    spin()
    return flight.finished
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
      pose.current.landed = true
    }
    // It turns slowly from side to side until a hand takes it.
    let request = 0
    let since = 0
    let before = 0
    const sway = (now: number) => {
      const state = pose.current
      const seconds = before ? Math.min(0.05, (now - before) / 1000) : 0
      before = now
      if (state.landed && !closing.current) {
        if (state.drag) since = -1.2
        else {
          since += seconds
          const pull = since < 0 ? 0 : Math.min(1, seconds * 2.4)
          const quiet = calm()
          state.yaw += ((quiet ? 0 : Math.sin(since * 0.9) * 34) - state.yaw) * pull
          state.pitch += ((quiet ? 0 : 7) - state.pitch) * pull
        }
        turnPhoto.current?.(state.yaw, state.pitch)
      }
      request = requestAnimationFrame(sway)
    }
    request = requestAnimationFrame(sway)
    return () => {
      cancelAnimationFrame(request)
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
          <div onPointerDown={(event) => { const { yaw, pitch, landed } = pose.current; if (!landed) return; event.currentTarget.setPointerCapture(event.pointerId); pose.current.drag = { x: event.clientX, y: event.clientY, yaw, pitch } }} onPointerMove={(event) => { const state = pose.current; if (!state.drag) return; state.yaw = Math.max(-66, Math.min(66, state.drag.yaw + (event.clientX - state.drag.x) * 0.55)); state.pitch = Math.max(-14, Math.min(24, state.drag.pitch + (event.clientY - state.drag.y) * 0.25)) }} onPointerUp={() => { pose.current.drag = null }} onPointerCancel={() => { pose.current.drag = null }} className="relative flex h-[14rem] cursor-grab touch-pan-y select-none items-end justify-center overflow-hidden bg-[radial-gradient(ellipse_at_50%_30%,#8d9ca2_0%,#5d7079_48%,#46575e_100%)] pb-7 [--tall:10.5rem] active:cursor-grabbing sm:h-auto sm:min-h-[27rem] sm:pb-14 sm:[--tall:20rem]">
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-b from-[#aab4b8] to-[#8a979c] sm:h-20" />
            <span aria-hidden="true" className="absolute bottom-5 h-5 w-40 rounded-[50%] bg-black/45 blur-md sm:bottom-10" />
            <span className="relative block" style={{ width: `min(72%, calc(var(--tall) * ${(pack.width / pack.height).toFixed(3)}))`, aspectRatio: `${pack.width} / ${pack.height}` }}><SolidProduct pack={pack} alt={product.name} turn={turnPhoto} box={photo} className="block size-full" /></span>
            <p className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center text-xs font-semibold text-night sm:bottom-3 sm:text-sm">Drag to turn it</p>
          </div>
          <div className="flex flex-col p-6 sm:p-8">
            <p className="text-sm text-muted-foreground">{product.brand}</p>
            <h2 id="picked-title" className="mt-1 text-balance font-display text-2xl font-semibold leading-tight tracking-[-0.02em]">{product.name}</h2>
            <p className="mt-3 text-2xl font-semibold text-primary"><Price product={product} large /></p>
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
      <SolidProduct pack={pack} alt="" turn={turnFlyer} box={flyer} className="pointer-events-none fixed z-10 block opacity-0 drop-shadow-2xl [will-change:transform]" />
    </dialog>
  )
}

type Hand = { x: number; y: number; touch: boolean; up: boolean; cancel: boolean }

/** A product that is being carried. It swings behind the hand, and a paper bag waits for it at the bottom. */
function HeldProduct({ picked, hand, onDone }: { picked: Picked; hand: RefObject<Hand>; onDone: (added: boolean) => void }) {
  const { pack, source } = picked
  const { add } = useCart()
  const item = useRef<HTMLSpanElement>(null)
  const turn = useRef<Turn>(null)
  const back = useRef<HTMLDivElement>(null)
  const front = useRef<HTMLDivElement>(null)
  const [label, setLabel] = useState<'wait' | 'over' | 'added'>('wait')

  useEffect(() => {
    const element = item.current
    const bag = front.current
    if (!element || !bag) return
    const quiet = calm()
    const start = source.getBoundingClientRect()
    Object.assign(element.style, { width: `${start.width}px`, height: `${start.height}px` })
    source.style.visibility = 'hidden'
    const grow = Math.min(1.6, Math.max(1.1, 230 / start.height))
    let x = start.left + start.width / 2
    let y = start.top + start.height / 2
    let speedX = 0
    let speedY = 0
    let scale = 1
    let lean = 0
    let yaw = 0
    let pitch = 0
    let before = performance.now()
    let request = 0
    let gone = false
    let wasOver = false
    const at = (left: number, top: number, turn: number, size: number) => `translate3d(${left - start.width / 2}px, ${top - start.height / 2}px, 0) rotate(${turn}deg) scale(${size})`

    const finish = async (over: boolean) => {
      const now = at(x, y, lean, scale)
      if (over) {
        const box = bag.getBoundingClientRect()
        const middle = box.left + box.width / 2
        const fit = Math.min(scale, (box.width * 0.62) / start.width, 210 / start.height)
        const mouth = box.top - (start.height * fit) / 2 - 12
        await element.animate([{ transform: now }, { transform: at(middle, mouth, -4, fit), offset: 0.45, easing: 'cubic-bezier(0.5, 0, 0.9, 0.5)' }, { transform: at(middle, box.top + (start.height * fit) / 2 + 24, 3, fit) }], { duration: quiet ? 1 : 560, easing: 'ease-out', fill: 'forwards' }).finished.catch(() => undefined)
        if (gone) return
        add(pack.product)
        setLabel('added')
        element.style.opacity = '0'
        bumpCart()
        if (!quiet) for (const part of [front.current, back.current]) part?.animate([{ transform: 'none' }, { transform: 'translateY(7%) scale(1.05, 0.93)' }, { transform: 'translateY(-4%) scale(0.98, 1.03)' }, { transform: 'none' }], { duration: 420, easing: 'ease-out' })
        await new Promise((resolve) => window.setTimeout(resolve, 900))
        if (!gone) onDone(true)
        return
      }
      const home = source.getBoundingClientRect()
      await element.animate([{ transform: now }, { transform: at(home.left + home.width / 2, home.top + home.height / 2, 0, 1) }], { duration: quiet ? 1 : 420, easing: EASE, fill: 'forwards' }).finished.catch(() => undefined)
      if (!gone) onDone(false)
    }
    const follow = (now: number) => {
      const { x: handX, y: handY, touch, up, cancel } = hand.current
      const seconds = Math.min(0.032, (now - before) / 1000)
      before = now
      // A finger hides what is under it, so the product is carried a little above.
      const goalY = handY - (touch ? start.height * 0.45 : 0)
      if (quiet) { x = handX; y = goalY } else {
        speedX += ((handX - x) * 210 - speedX * 21) * seconds
        speedY += ((goalY - y) * 210 - speedY * 21) * seconds
        x += speedX * seconds
        y += speedY * seconds
        lean += (Math.max(-12, Math.min(12, speedX * 0.011)) - lean) * Math.min(1, seconds * 11)
        yaw += (Math.max(-62, Math.min(62, speedX * 0.07 + Math.sin(now / 900) * 24)) - yaw) * Math.min(1, seconds * 7)
        pitch += (Math.max(-12, Math.min(24, 8 + speedY * 0.02)) - pitch) * Math.min(1, seconds * 7)
        turn.current?.(yaw, pitch)
      }
      scale += (grow - scale) * Math.min(1, seconds * 9)
      element.style.transform = at(x, y, lean, scale)
      element.style.opacity = '1'
      const box = bag.getBoundingClientRect()
      const over = !cancel && handX > box.left - 50 && handX < box.right + 50 && handY > box.top - 110
      if (over !== wasOver) { wasOver = over; setLabel(over ? 'over' : 'wait'); if (over && touch) navigator.vibrate?.(10) }
      if (up) finish(over)
      else request = requestAnimationFrame(follow)
    }
    request = requestAnimationFrame(follow)
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') { hand.current.cancel = true; hand.current.up = true } }
    window.addEventListener('keydown', key)
    return () => { gone = true; cancelAnimationFrame(request); window.removeEventListener('keydown', key); source.style.visibility = '' }
  }, [add, hand, onDone, pack.product, source])

  const bag = 'absolute inset-x-0 bottom-0 mx-auto w-44 origin-bottom sm:w-52'
  const open = `size-full origin-bottom transition-transform duration-300 ${label === 'over' ? 'scale-110' : ''}`
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-clip">
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#131d25]/80 to-transparent" />
      <div className={`bag-in ${bag} h-44 sm:h-52`}><div className={open}><div ref={back} aria-hidden="true" className="relative size-full origin-bottom">
        <span className="absolute inset-x-[27%] -top-[17%] h-[38%] rounded-t-full border-[5px] border-b-0 border-[#b98f4a]" />
        <span className="absolute inset-0 bg-gradient-to-b from-[#8f98a0] to-[#c9d1d6] [clip-path:polygon(4%_0,96%_0,100%_100%,0_100%)]" />
      </div></div></div>
      <SolidProduct pack={pack} alt="" turn={turn} box={item} className="absolute left-0 top-0 block opacity-0 drop-shadow-2xl [will-change:transform]" />
      <div className={`bag-in ${bag} h-40 sm:h-[11.75rem]`}><div className={open}><div ref={front} className="relative flex size-full origin-bottom flex-col items-center justify-center gap-2 bg-gradient-to-br from-white via-[#f6f7f8] to-[#d9e0e4] [clip-path:polygon(3%_0,97%_0,100%_100%,0_100%)]">
        <LogoMark className="size-16 mix-blend-multiply sm:size-20" />
        <p role="status" className="text-sm font-semibold text-primary">{label === 'added' ? 'In your bag' : label === 'over' ? 'Let go to add' : 'Drop it in here'}</p>
      </div></div></div>
    </div>
  )
}

/** Real products from the shop on deep shelves. Walk along by dragging the shelf, touch a product to look closer, or carry it into the bag. */
export default function ShelfWalk({ bays }: { bays: ShelfBay[] }) {
  const view = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const [paused, setPaused] = useState(false)
  // Only the shelves in view and the next one load their pictures. Together they are 80 files, and the free Vercel plan counts every file.
  const [ready, setReady] = useState<number[]>([0, 1])
  const readyNow = useRef(new Set([0, 1]))
  const [picked, setPicked] = useState<Picked | null>(null)
  const walk = useRef({ at: 0, push: 0, goal: null as number | null, hold: false, hover: false, down: null as null | { x: number; at: number; last: number; time: number; moved: boolean } })
  const [held, setHeld] = useState<Picked | null>(null)
  const hand = useRef<Hand>({ x: 0, y: 0, touch: false, up: false, cancel: false })
  const touched = useRef<Picked | null>(null) // the product under the finger
  const holdTimer = useRef<number | undefined>(undefined)
  const carrying = useRef(false)
  const stopped = paused || picked !== null || held !== null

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
      if (half && readyNow.current.size < bays.length) {
        const width = half / bays.length
        let more = false
        for (let index = Math.floor(state.at / width); index * width < state.at + frame.clientWidth + width / 2; index += 1) {
          const bay = index % bays.length
          if (!readyNow.current.has(bay)) { readyNow.current.add(bay); more = true }
        }
        if (more) setReady([...readyNow.current])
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
  }, [stopped, bays.length])

  // Now and then one product steps forward by itself, to show that it can be taken.
  useEffect(() => {
    if (stopped || calm()) return
    const timer = window.setInterval(() => {
      if (document.hidden || walk.current.down) return
      const width = view.current?.clientWidth || 0
      const near = [...(track.current?.querySelectorAll<HTMLElement>('[data-pack]') || [])].filter((item) => { const box = item.getBoundingClientRect(); return box.left > width * 0.08 && box.right < width * 0.92 && box.bottom > 0 && box.top < window.innerHeight })
      const one = near[Math.floor(Math.random() * near.length)]
      one?.animate([{ transform: 'none' }, { transform: 'translateY(3%) scale(1.05)', offset: 0.45 }, { transform: 'none' }], { duration: 1300, easing: 'ease-in-out' })
    }, 2200)
    return () => window.clearInterval(timer)
  }, [stopped])

  // The page must not scroll while a finger carries a product.
  useEffect(() => {
    const frame = view.current
    if (!frame) return
    const stay = (event: TouchEvent) => { if (carrying.current) event.preventDefault() }
    frame.addEventListener('touchmove', stay, { passive: false })
    return () => { frame.removeEventListener('touchmove', stay); window.clearTimeout(holdTimer.current) }
  }, [])

  const lift = (pointerId: number) => {
    if (!touched.current || carrying.current || held) return
    carrying.current = true
    walk.current.down = null; walk.current.push = 0; walk.current.goal = null
    try { view.current?.setPointerCapture(pointerId) } catch { /* the finger is already gone */ }
    if (hand.current.touch) navigator.vibrate?.(15)
    setHeld(touched.current)
  }
  const putDown = useCallback((added: boolean) => {
    const source = touched.current?.source
    touched.current = null
    setHeld(null)
    // The next one takes its place.
    if (added && source && !calm()) source.animate([{ transform: 'translate(7%, -6%) scale(0.95)', filter: 'brightness(0.7)' }, { transform: 'none', filter: 'none' }], { duration: 650, easing: EASE })
  }, [])

  const down = (event: PointerEvent) => {
    if (event.button !== 0 || held) return
    const state = walk.current
    const { pointerId } = event
    hand.current = { x: event.clientX, y: event.clientY, touch: event.pointerType === 'touch', up: false, cancel: false }
    window.clearTimeout(holdTimer.current)
    if (touched.current && hand.current.touch) holdTimer.current = window.setTimeout(() => lift(pointerId), 260)
    state.goal = null; state.push = 0
    state.down = { x: event.clientX, at: state.at, last: event.clientX, time: event.timeStamp, moved: false }
  }
  const move = (event: PointerEvent) => {
    if (carrying.current) { hand.current.x = event.clientX; hand.current.y = event.clientY; return }
    const state = walk.current
    if (!state.down) return
    const distance = event.clientX - state.down.x
    const far = Math.hypot(distance, event.clientY - hand.current.y)
    if (!state.down.moved && far < 7) return
    window.clearTimeout(holdTimer.current)
    if (!state.down.moved && !hand.current.touch && touched.current) { hand.current.x = event.clientX; hand.current.y = event.clientY; lift(event.pointerId); return }
    if (!state.down.moved) { state.down.moved = true; view.current?.setPointerCapture(event.pointerId) }
    const time = Math.max(1, event.timeStamp - state.down.time)
    state.push = state.push * 0.6 - ((event.clientX - state.down.last) / time) * 1000 * 0.4
    state.down.last = event.clientX; state.down.time = event.timeStamp
    state.at = state.down.at - distance
  }
  const dragged = useRef(false)
  const up = (event: PointerEvent) => {
    window.clearTimeout(holdTimer.current)
    dragged.current = Boolean(walk.current.down?.moved) || carrying.current
    if (carrying.current) { carrying.current = false; hand.current.cancel = event.type === 'pointercancel'; hand.current.up = true } else if (!held) touched.current = null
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
          <Link href={bay.href} tabIndex={copy ? -1 : undefined} draggable={false} onClick={(event) => { if (dragged.current) event.preventDefault() }} className="absolute left-1/2 top-[1.2%] -translate-x-1/2 rounded-[5px] bg-white px-3 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-night shadow-sm hover:underline sm:px-4 sm:text-sm">{bay.title}</Link>
          {bay.rows.map((row, rowIndex) => (
            <ul key={rowIndex} className="absolute inset-x-[2.5%] flex items-end justify-evenly" style={{ bottom: ROW_BOTTOM[rowIndex] }}>
              {row.map((pack, packIndex) => (
                <li key={pack.product.slug} className="stock" style={{ animationDelay: `${(bayIndex % 2) * 260 + rowIndex * 130 + packIndex * 110}ms` }}>
                  <Link href={`/products/${pack.product.slug}`} tabIndex={copy ? -1 : undefined} draggable={false} onPointerDown={(event) => { const source = (event.target as HTMLElement).closest<HTMLElement>('[data-pack]'); if (!held) touched.current = source ? { pack, source } : null }} onFocus={(event) => show(event.currentTarget)} onClick={(event) => take(event, pack)} aria-haspopup="dialog" aria-label={`${pack.product.name}, ${formatNPR(pack.product.price, pack.product.currency)}`} className="group relative flex items-end gap-[0.3rem] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
                    {ready.includes(bayIndex) && <Behind photo={pack.photo} />}
                    <span aria-hidden="true" className="absolute inset-x-[-3%] bottom-[-0.3rem] h-[0.7rem] rounded-[50%] bg-black/50 blur-[4px]" />
                    <img data-pack src={ready.includes(bayIndex) ? pack.photo : undefined} alt="" width={pack.width} height={pack.height} draggable={false} className="relative max-w-none origin-bottom transition-transform duration-300 hover:translate-y-0.5 hover:scale-105 motion-reduce:transform-none" style={{ height: `calc(var(--shelf) * ${(pack.size / SHELF_HEIGHT).toFixed(4)})`, width: `calc(var(--shelf) * ${((pack.size / SHELF_HEIGHT) * (pack.width / pack.height)).toFixed(4)})` }} />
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
        <p className="text-sm text-white/85 sm:text-base">Tap a product to look closer, or hold it and drop it in your bag.</p>
        <div className="flex shrink-0 gap-2">
          <button type="button" onClick={() => step(-1)} aria-label="Walk left" className={control}><ArrowLeft className="size-5" aria-hidden="true" /></button>
          <button type="button" onClick={() => setPaused((value) => !value)} aria-label={paused ? 'Start moving the shelf' : 'Stop moving the shelf'} className={`${control} motion-reduce:hidden`}>{paused ? <Play className="size-4" aria-hidden="true" /> : <Pause className="size-4" aria-hidden="true" />}</button>
          <button type="button" onClick={() => step(1)} aria-label="Walk right" className={control}><ArrowRight className="size-5" aria-hidden="true" /></button>
        </div>
      </div>
      <div ref={view} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerEnter={(event) => { if (event.pointerType === 'mouse') walk.current.hover = true }} onPointerLeave={() => { walk.current.hover = false }} onBlur={() => { walk.current.hold = false }} onContextMenu={(event) => { if (hand.current.touch) event.preventDefault() }} className="relative cursor-grab [-webkit-touch-callout:none] touch-pan-y select-none overflow-hidden active:cursor-grabbing">
        <div aria-hidden="true" className="h-9 bg-[radial-gradient(90%_130%_at_50%_100%,#f3a24a_0%,#a96b34_32%,transparent_78%)] opacity-80 sm:h-12" />
        <div ref={track} className="flex h-[var(--shelf)] w-max [will-change:transform]">{strip(false)}{strip(true)}</div>
      </div>
      {held && <HeldProduct picked={held} hand={hand} onDone={putDown} />}
      {picked && <PickedProduct key={picked.pack.product.slug} picked={picked} onDone={() => setPicked(null)} />}
    </section>
  )
}
