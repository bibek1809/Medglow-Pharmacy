'use client'

import Link from '@/components/AppLink'
import { useRef, type MouseEvent, type PointerEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import Rise from '@/components/Rise'
import { formatNPR } from '@/lib/product-types'
import type { Pack } from '@/lib/shelf'

// Where each sticker lies: from the left, from the top, height (all in % of the table) and how crooked it is.
const SPOTS = [
  { left: 1, top: 4, height: 66, turn: -9 },
  { left: 27, top: 32, height: 58, turn: 7 },
  { left: 51, top: 2, height: 62, turn: -5 },
  { left: 75, top: 32, height: 55, turn: 10 },
]
// A white edge around the cut-out photo, like a sticker.
const EDGE = 'drop-shadow(3px 0 0 #fff) drop-shadow(-3px 0 0 #fff) drop-shadow(0 3px 0 #fff) drop-shadow(0 -3px 0 #fff) drop-shadow(0 12px 14px rgb(44 33 8 / 0.28))'

function Sticker({ pack, spot }: { pack: Pack; spot: (typeof SPOTS)[number] }) {
  const item = useRef<HTMLAnchorElement>(null)
  const grab = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const place = useRef({ x: 0, y: 0 })
  const dragged = useRef(false)
  const { product } = pack

  const draw = (turn: number, lifted: boolean) => {
    if (item.current) item.current.style.transform = `translate(${place.current.x}px, ${place.current.y}px) rotate(${turn}deg) scale(${lifted ? 1.1 : 1})`
  }
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return
    grab.current = { x: event.clientX - place.current.x, y: event.clientY - place.current.y, moved: false }
    dragged.current = false
    item.current?.setPointerCapture(event.pointerId) // also follows a quick pull
  }
  const move = (event: PointerEvent) => {
    const hold = grab.current
    const element = item.current
    const table = element?.parentElement
    if (!hold || !element || !table) return
    const x = event.clientX - hold.x
    const y = event.clientY - hold.y
    if (!hold.moved) {
      if (Math.hypot(x - place.current.x, y - place.current.y) < 6) return
      hold.moved = true
      element.style.zIndex = String(Number(table.dataset.top || 1) + 1)
      table.dataset.top = element.style.zIndex
    }
    // Stickers stay on the table.
    const lean = Math.max(-14, Math.min(14, (x - place.current.x) * 1.6))
    place.current.x = Math.max(-element.offsetLeft, Math.min(table.clientWidth - element.offsetLeft - element.offsetWidth, x))
    place.current.y = Math.max(-element.offsetTop, Math.min(table.clientHeight - element.offsetTop - element.offsetHeight, y))
    draw(spot.turn + lean, true)
  }
  const up = () => {
    if (!grab.current) return
    dragged.current = grab.current.moved
    grab.current = null
    draw(spot.turn, false)
  }
  return (
    <Link
      ref={item}
      href={`/products/${product.slug}`}
      draggable={false}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClick={(event: MouseEvent) => { if (dragged.current) { event.preventDefault(); dragged.current = false } }}
      className="absolute flex cursor-grab touch-pan-y select-none flex-col items-center transition-transform duration-300 ease-out focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary active:cursor-grabbing active:duration-75 motion-reduce:transition-none"
      style={{ left: `${spot.left}%`, top: `${spot.top}%`, transform: `rotate(${spot.turn}deg)` }}
    >
      <img src={pack.photo} alt="" width={pack.width} height={pack.height} loading="lazy" draggable={false} className="w-auto max-w-none" style={{ height: `calc(var(--table) * ${spot.height / 100})`, filter: EDGE }} />
      <span className="mt-2 whitespace-nowrap rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white sm:text-sm"><span className="sr-only">{product.name}, </span>{formatNPR(product.price, product.currency)}</span>
    </Link>
  )
}

/** Baby care with a lighter touch: product stickers on a table that can be pushed around. */
export default function BabyPlay({ packs }: { packs: Pack[] }) {
  if (!packs.length) return null
  return (
    <section className="relative overflow-clip bg-[#f8e9c6] py-14 sm:py-20" aria-labelledby="baby-title">
      <svg aria-hidden="true" viewBox="0 0 1440 620" preserveAspectRatio="xMidYMid slice" fill="none" className="absolute inset-x-0 bottom-0 h-[52%] w-full lg:h-full">
        <path pathLength={1} d="M500 680C430 520 600 360 520 210S660 -30 760 150 590 530 800 510 920 160 1070 190 1150 480 1010 490 930 240 1160 110 1420 110 1520 320" stroke="#e3b862" strokeWidth={5} strokeLinecap="round" className="loop-line" />
      </svg>
      <div className="wrap relative grid items-center gap-8 lg:grid-cols-[20rem_1fr] lg:gap-14">
        <div>
          <h2 id="baby-title" className="display"><Rise scroll text="Soft things for small people" /></h2>
          <p className="mt-4 max-w-sm leading-relaxed sm:text-lg">Bath, powder, oil and diapers for your baby. Push the stickers around, or tap one to see it.</p>
          <Link href="/shop/baby-care" className="btn btn-primary mt-6 px-7">See all baby care<ArrowRight className="size-4" aria-hidden="true" /></Link>
        </div>
        <div className="relative h-[calc(var(--table)*1.08)] [--table:17rem] sm:[--table:24rem] lg:[--table:27rem]">
          {packs.slice(0, SPOTS.length).map((pack, index) => <Sticker key={pack.product.slug} pack={pack} spot={SPOTS[index]} />)}
        </div>
      </div>
    </section>
  )
}
