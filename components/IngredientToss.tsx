'use client'

import Link from '@/components/AppLink'
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

export type Ingredient = { name: string; query: string; count: number }

// Colours of the capsules, taken in turn: body, end cap.
const LOOKS = [
  'bg-primary text-white [&>b]:bg-accent [&>b]:text-primary',
  'bg-accent text-primary [&>b]:bg-primary [&>b]:text-white',
  'bg-white text-primary ring-2 ring-inset ring-primary [&>b]:bg-primary [&>b]:text-white',
  'bg-night text-white [&>b]:bg-white [&>b]:text-night',
]
const TILTS = [-7, 4, -3, 8, -5, 2, 6, -8, 3, -4, 7, -2, 5, -6]

type Body = { x: number; y: number; vx: number; vy: number; turn: number }

function Pill({ item, index }: { item: Ingredient; index: number }) {
  const pill = useRef<HTMLAnchorElement>(null)
  const body = useRef<Body>({ x: 0, y: 0, vx: 0, vy: 0, turn: 0 })
  const grab = useRef<{ dx: number; dy: number; moved: boolean; t: number; px: number; py: number } | null>(null)
  const dragged = useRef(false)
  const frame = useRef(0)
  const tilt = TILTS[index % TILTS.length]

  const draw = (lifted = false) => {
    const { x, y, turn } = body.current
    if (pill.current) pill.current.style.transform = `translate(${x}px, ${y}px) rotate(${tilt + turn}deg) scale(${lifted ? 1.08 : 1})`
  }
  // How far the capsule may go each way without leaving the table.
  const limits = () => {
    const element = pill.current
    const table = element?.closest('ul')
    if (!element || !table) return null
    const box = element.getBoundingClientRect()
    const room = table.getBoundingClientRect()
    const { x, y } = body.current
    return { minX: x - (box.left - room.left), maxX: x + (room.right - box.right), minY: y - (box.top - room.top), maxY: y + (room.bottom - box.bottom) }
  }

  // After a throw the capsule slides on, bounces off the table edge and slows down.
  const glide = () => {
    cancelAnimationFrame(frame.current)
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(40, now - last) / 16.7
      last = now
      const b = body.current
      const edge = limits()
      if (!edge) return
      const slow = Math.pow(0.93, dt)
      b.vx *= slow
      b.vy *= slow
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.x < edge.minX || b.x > edge.maxX) { b.x = Math.max(edge.minX, Math.min(edge.maxX, b.x)); b.vx *= -0.55 }
      if (b.y < edge.minY || b.y > edge.maxY) { b.y = Math.max(edge.minY, Math.min(edge.maxY, b.y)); b.vy *= -0.55 }
      b.turn = Math.max(-25, Math.min(25, b.turn * 0.96 + b.vx * 0.5 * dt))
      draw()
      if (Math.hypot(b.vx, b.vy) > 0.08 || Math.abs(b.turn) > 0.3) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const down = (event: PointerEvent) => {
    if (event.button !== 0) return
    cancelAnimationFrame(frame.current)
    const b = body.current
    grab.current = { dx: event.clientX - b.x, dy: event.clientY - b.y, moved: false, t: performance.now(), px: event.clientX, py: event.clientY }
    dragged.current = false
    b.vx = 0
    b.vy = 0
    pill.current?.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent) => {
    const hold = grab.current
    const element = pill.current
    const edge = limits()
    if (!hold || !element || !edge) return
    const b = body.current
    const x = event.clientX - hold.dx
    const y = event.clientY - hold.dy
    if (!hold.moved) {
      if (Math.hypot(x - b.x, y - b.y) < 6) return
      hold.moved = true
      const table = element.closest('ul')!
      element.style.zIndex = String(Number(table.dataset.top || 1) + 1)
      table.dataset.top = element.style.zIndex
      element.style.transitionDuration = '0ms'
    }
    // Speed of the last movement, in pixels per frame, for the throw.
    const now = performance.now()
    const dt = Math.max(1, now - hold.t) / 16.7
    b.vx = b.vx * 0.4 + ((event.clientX - hold.px) / dt) * 0.6
    b.vy = b.vy * 0.4 + ((event.clientY - hold.py) / dt) * 0.6
    hold.t = now
    hold.px = event.clientX
    hold.py = event.clientY
    b.x = Math.max(edge.minX, Math.min(edge.maxX, x))
    b.y = Math.max(edge.minY, Math.min(edge.maxY, y))
    b.turn = Math.max(-18, Math.min(18, b.vx * 1.5))
    draw(true)
  }
  const up = () => {
    const hold = grab.current
    if (!hold) return
    dragged.current = hold.moved
    grab.current = null
    if (pill.current) pill.current.style.transitionDuration = ''
    if (!hold.moved) return
    // A pause before letting go means a gentle put-down, not a throw.
    if (performance.now() - hold.t > 90 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { body.current.vx = 0; body.current.vy = 0 }
    glide()
  }

  return (
    <li className="toss-drop" style={{ '--i': index } as React.CSSProperties}>
      <Link
        ref={pill}
        href={`/shop?q=${encodeURIComponent(item.query)}`}
        draggable={false}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClick={(event: MouseEvent) => { if (dragged.current) { event.preventDefault(); dragged.current = false } }}
        className={`relative flex cursor-grab touch-pan-y select-none items-center overflow-hidden rounded-full pl-4 text-sm font-semibold shadow-[0_10px_22px_-12px_rgb(18_58_102/0.55)] transition-transform duration-300 ease-out will-change-transform focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary active:cursor-grabbing sm:pl-6 sm:text-lg ${LOOKS[index % LOOKS.length]}`}
        style={{ transform: `rotate(${tilt}deg)` }}
      >
        <span className="py-2.5 pr-3 sm:py-3.5 sm:pr-4">{item.name}</span>
        <b className="self-stretch px-3 py-2.5 text-xs font-semibold tabular-nums sm:px-3.5 sm:py-3.5 sm:text-sm">{item.count}<span className="sr-only"> products</span></b>
      </Link>
    </li>
  )
}

/** Shop by ingredient: capsules to pick up and throw around. A tap opens the products with that ingredient. */
export default function IngredientToss({ items }: { items: Ingredient[] }) {
  if (!items.length) return null
  return (
    <section className="overflow-clip border-t border-border py-12 sm:py-16" aria-labelledby="ingredient-title">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h2 id="ingredient-title" className="heading">Shop by ingredient</h2>
          <p className="text-muted-foreground">Throw them around, or tap one to see its products.</p>
        </div>
        <ul className="relative mt-7 flex min-h-72 flex-wrap content-center items-center justify-center gap-x-3 gap-y-4 rounded-[2rem] bg-muted px-4 py-10 sm:min-h-80 sm:gap-x-6 sm:gap-y-7 sm:px-10">
          {items.map((item, index) => <Pill key={item.query} item={item} index={index} />)}
        </ul>
      </div>
    </section>
  )
}
