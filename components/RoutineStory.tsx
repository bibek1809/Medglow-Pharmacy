'use client'

import Link from '@/components/AppLink'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { createDust } from '@/lib/particles'
import { formatNPR } from '@/lib/product-types'
import type { Pack } from '@/lib/shelf'

export type StoryStep = { name: string; title: string; gold: string; text: string; href: string; link: string; pack: Pack | null }

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** A daily routine told while scrolling. Gold dust forms each step around a real product. */
export default function RoutineStory({ steps }: { steps: StoryStep[] }) {
  const outer = useRef<HTMLElement>(null)
  const screen = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const items = useRef<(HTMLElement | null)[]>([])
  const chosen = useRef(0) // only for people who switched animations off
  const [active, setActive] = useState(0)
  const reach = steps.length - 0.45 // the last step stays a little longer

  useEffect(() => {
    const section = outer.current
    const view = screen.current
    const middle = stage.current
    const surface = canvas.current
    if (!section || !view || !middle || !surface) return
    const quiet = calm()
    const dust = createDust(surface, window.innerWidth < 768 ? 8000 : 19000, '/logo-mark.webp')
    const pointer: [number, number] = [-9999, -9999]
    const follow = (event: PointerEvent) => { const box = view.getBoundingClientRect(); pointer[0] = event.clientX - box.left; pointer[1] = event.clientY - box.top }
    const leave = () => { pointer[0] = -9999; pointer[1] = -9999 }
    view.addEventListener('pointermove', follow)
    view.addEventListener('pointerleave', leave)
    let request = 0
    let shown = false
    let current = -1
    const draw = (now: number) => {
      const box = section.getBoundingClientRect()
      const raw = Math.min(steps.length - 1, clamp(-box.top / Math.max(1, box.height - window.innerHeight)) * reach)
      const base = Math.floor(raw)
      const part = clamp((raw - base - 0.4) / 0.6)
      const at = quiet ? chosen.current : base + part * part * (3 - 2 * part)
      const outside = view.getBoundingClientRect()
      const inside = middle.getBoundingClientRect()
      dust?.draw({ shape: at, time: quiet ? 1 : now / 1000, pointer, centre: [inside.left - outside.left + inside.width / 2, inside.top - outside.top + inside.height / 2], radius: Math.min(inside.width, inside.height) * 0.42 })
      items.current.forEach((item, index) => {
        if (!item) return
        const away = index - at
        item.style.opacity = String(clamp(1.15 - Math.abs(away) * 2.1))
        item.style.visibility = Math.abs(away) > 0.56 ? 'hidden' : 'visible'
        item.style.transform = `perspective(1000px) translate3d(0, ${away * 85}%, 0) rotateY(${away * -70}deg) rotateZ(${away * 14}deg) scale(${1 - Math.abs(away) * 0.35})`
      })
      const nearest = Math.round(at)
      if (nearest !== current) { current = nearest; setActive(nearest) }
      request = shown ? requestAnimationFrame(draw) : 0
    }
    const observer = new IntersectionObserver(([entry]) => {
      shown = entry.isIntersecting
      if (shown && !request) request = requestAnimationFrame(draw)
    }, { rootMargin: '100px' })
    observer.observe(section)
    return () => {
      cancelAnimationFrame(request)
      observer.disconnect()
      view.removeEventListener('pointermove', follow)
      view.removeEventListener('pointerleave', leave)
      dust?.stop()
    }
  }, [steps.length, reach])

  const go = useCallback((index: number) => {
    const section = outer.current
    if (!section) return
    if (calm()) { chosen.current = index; return }
    const box = section.getBoundingClientRect()
    window.scrollTo({ top: box.top + window.scrollY + ((index + 0.18) / reach) * (box.height - window.innerHeight), behavior: 'smooth' })
  }, [reach])

  return (
    <section ref={outer} aria-labelledby="story-title" className="relative bg-[#131d25] text-white motion-reduce:!h-auto" style={{ height: `${steps.length * 85 + 60}vh` }}>
      <div ref={screen} className="sticky top-0 h-dvh min-h-[36rem] overflow-clip motion-reduce:relative">
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full [mask-image:linear-gradient(to_top,rgb(0_0_0/0.25)_38%,black_52%)] lg:[mask-image:linear-gradient(to_right,rgb(0_0_0/0.25)_34%,black_46%)]" />
        <div className="wrap relative flex h-full flex-col pt-16 lg:flex-row lg:items-center">
          <div className="grid shrink-0 max-lg:order-last max-lg:pb-24 lg:w-[26rem]">
            {steps.map((step, index) => {
              const Title = index ? 'h3' : 'h2'
              return (
                <div key={step.name} inert={index !== active} className={`flex flex-col transition duration-500 ease-out [grid-area:1/1] motion-reduce:transition-none lg:justify-center ${index === active ? 'opacity-100 delay-150' : `opacity-0 ${index < active ? '-translate-y-8' : 'translate-y-8'}`}`}>
                  <Title id={index ? undefined : 'story-title'} className="display">{step.title} <span className="text-accent">{step.gold}</span></Title>
                  <p className="mt-3 max-w-md leading-relaxed text-white/85 sm:mt-4 sm:text-lg">{step.text}</p>
                  {step.pack && <p className="mt-3 text-sm text-white/75 sm:mt-4">{step.pack.product.name}, <span className="whitespace-nowrap font-semibold text-white">{formatNPR(step.pack.product.price, step.pack.product.currency)}</span></p>}
                  <Link href={step.href} className="btn btn-glow mt-5 self-start px-6 sm:mt-7">{step.link}<ArrowRight className="size-4" aria-hidden="true" /></Link>
                </div>
              )
            })}
          </div>
          <div ref={stage} className="relative min-h-0 flex-1 before:absolute before:-inset-[12%] before:bg-[radial-gradient(closest-side,rgb(239_208_143/0.2),rgb(80_130_190/0.1)_55%,transparent)] max-lg:my-3 lg:h-[78%]">
            {steps.map((step, index) => step.pack && (
              <div key={step.name} className="absolute inset-0 flex items-center justify-center">
                <Link ref={(element) => { items.current[index] = element }} href={`/products/${step.pack.product.slug}`} tabIndex={index === active ? undefined : -1} aria-label={step.pack.product.name} className="flex h-[58%] max-w-[70%] items-center justify-center opacity-0">
                  <img src={step.pack.photo} alt="" width={step.pack.width} height={step.pack.height} loading="lazy" draggable={false} className="story-float h-full w-auto object-contain drop-shadow-[0_2rem_2.5rem_rgb(0_0_0/0.55)]" />
                </Link>
              </div>
            ))}
          </div>
          <ol aria-label="Steps" className="flex shrink-0 max-lg:absolute max-lg:bottom-6 max-lg:left-3 lg:flex-col">
            {steps.map((step, index) => (
              <li key={step.name}>
                <button type="button" onClick={() => go(index)} aria-label={step.name} aria-current={index === active ? 'step' : undefined} className="group flex size-9 items-center justify-center lg:h-11 lg:w-32 lg:justify-end lg:gap-3">
                  <span aria-hidden="true" className={`text-sm font-medium transition-opacity max-lg:hidden ${index === active ? 'text-accent' : 'opacity-0 group-hover:opacity-80 group-focus-visible:opacity-80'}`}>{step.name}</span>
                  <span aria-hidden="true" className={`rounded-full transition-all duration-300 ${index === active ? 'size-3 bg-accent shadow-[0_0_16px_#efd08f]' : 'size-1.5 bg-white/60 group-hover:bg-white'}`} />
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
