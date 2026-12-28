import Link from '@/components/AppLink'
import { ArrowRight } from 'lucide-react'
import { festivalDay, lookOf, type Festival, type PictureName, type ThemeName } from '@/lib/festivals'

/** One small drawing that belongs to the festival, in a box of 24 by 28. */
export function Motif({ picture: theme, colour, second }: { picture: PictureName; colour: string; second: string }) {
  if (theme === 'christmas') return <><path d="M10 5h4v3h-4z" fill="#d9b26a" /><circle cx="12" cy="16" r="8" fill={colour} stroke="#00000026" /><path d="M4.6 14.5q7.4 4 14.8 0" stroke="#ffffffb0" strokeWidth="1.6" fill="none" /></>
  if (theme === 'newyear') return <path d="M3 4h18L12 24z" fill={colour} stroke="#00000026" />
  if (theme === 'sankranti') return <><circle cx="12" cy="14" r="8.5" fill={colour} stroke="#00000026" />{[[9, 11], [14, 10], [16, 15], [11, 16], [8, 15.5], [13, 19]].map(([x, y]) => <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="1.3" ry=".8" fill="#fff8e8" />)}</>
  if (theme === 'holi') return <><circle cx="12" cy="14" r="7" fill={colour} /><circle cx="4.5" cy="9" r="2.2" fill={colour} /><circle cx="20" cy="11" r="1.7" fill={colour} /><circle cx="18" cy="21" r="2.4" fill={second} /><circle cx="6" cy="21" r="1.6" fill={colour} /></>
  if (theme === 'teej') return <><circle cx="12" cy="14" r="8.5" fill="none" stroke={colour} strokeWidth="3.2" /><circle cx="12" cy="14" r="5" fill="none" stroke={second} strokeWidth="1.8" /></>
  if (theme === 'dashain') return <><path d="M12 2l8.5 10L12 22 3.5 12z" fill={colour} stroke="#00000026" /><path d="M12 2v20M3.5 12h17" stroke="#ffffff90" /><path d="M12 22q4 2 0 5" stroke={colour} strokeWidth="1.5" fill="none" /></>
  if (theme === 'heart') return <path d="M12 24C2 16 2.500 8 7.500 8c2.500 0 4 1.600 4.500 3 .5-1.400 2-3 4.500-3 5 0 5.500 8-4.500 16z" fill={colour} stroke="#00000026" />
  if (theme === 'flower') return <>{[0, 72, 144, 216, 288].map((turn) => <ellipse key={turn} cx="12" cy="9" rx="3.600" ry="5" fill={colour} stroke="#00000020" transform={`rotate(${turn} 12 14.500)`} />)}<circle cx="12" cy="14.500" r="3" fill={second} stroke="#00000026" /></>
  if (theme === 'star') return <path d="M12 4l3 6.800 7.300.7-5.500 4.900 1.600 7.200L12 19.900l-6.400 3.700 1.600-7.200-5.500-4.900 7.300-.7z" fill={colour} stroke="#00000026" />
  if (theme === 'moon') return <><path d="M15 5a9.500 9.500 0 1 0 6 13A8 8 0 0 1 15 5z" fill={colour} stroke="#00000026" /><circle cx="19.500" cy="10" r="1.800" fill={second} stroke="#00000026" /></>
  if (theme === 'leaf') return <><path d="M12 4c8 6 8 14 0 20C4 18 4 10 12 4z" fill={colour} stroke="#00000026" /><path d="M12 7v17M12 13l4-3M12 17l-4-3" stroke="#ffffffa0" fill="none" /></>
  return <><path d="M2 14h20q-2 9-10 9T2 14z" fill="#9c4a16" /><path d="M2 14h20" stroke="#e8a94f" strokeWidth="2" /><path d="M12 2q5.5 6 0 11Q6.500 8 12 2z" fill="#f7b52b" /><path d="M12 6.500q2.300 3 0 5.500-2.300-2.500 0-5.500z" fill="#fff3c9" /></>
}

/** A string of lights, flowers or kites across the whole page, under the header. */
export function FestivalGarland({ theme }: { theme: ThemeName }) {
  const { colours, soft, picture } = lookOf(theme)
  const id = `garland-${theme.replace('+', '-')}`
  return (
    <div aria-hidden="true" className="festival-garland pointer-events-none overflow-hidden" style={{ backgroundColor: soft }}>
      <svg width="100%" height="44" className="block">
        <defs>
          <pattern id={id} width="192" height="44" patternUnits="userSpaceOnUse">
            <path d="M0 3Q24 15 48 3Q72 15 96 3Q120 15 144 3Q168 15 192 3" fill="none" stroke="#5d7079" strokeWidth="1.4" />
            {[0, 1, 2, 3].map((place) => <g key={place} transform={`translate(${12 + place * 48} 9)`}><Motif picture={picture} colour={colours[place]} second={colours[(place + 1) % 4]} /></g>)}
            {[48, 96, 144].map((x, place) => <circle key={x} className="festival-light" style={{ animationDelay: `${place * 400}ms` }} cx={x} cy="7" r="3.2" fill={colours[(place + 1) % 4]} stroke="#00000022" />)}
          </pattern>
        </defs>
        <rect width="100%" height="44" fill={`url(#${id})`} />
      </svg>
    </div>
  )
}

/** The line at the very top of every page while a festival is on. */
export function FestivalBar({ festival }: { festival: Festival }) {
  const offer = festival.mode === 'on'
  return (
    <div className="text-sm font-medium text-white" style={{ backgroundColor: lookOf(festival.theme).bar }}>
      <p className="wrap flex min-h-10 flex-wrap items-center justify-center gap-x-3 gap-y-1 py-2 text-center">
        <span><strong>{festival.greeting}</strong>{offer && <span className="max-sm:block"><span className="max-sm:hidden"> · </span>{festival.percent}% off{festival.percent > 2 ? ' most products' : ''} until {festivalDay(festival.end)}</span>}</span>
        {offer && <Link href="/shop" className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold text-foreground transition-colors hover:bg-accent">Shop now<ArrowRight className="size-3.5" aria-hidden="true" /></Link>}
      </p>
    </div>
  )
}

/** Snow, petals, kites or colour that comes down over the home page twice, and then leaves the page alone. */
export function FestivalFall({ theme }: { theme: ThemeName }) {
  const { colours, fall } = lookOf(theme)
  return (
    <div aria-hidden="true" className="festival-fall pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {Array.from({ length: 22 }, (_, index) => {
        const size = fall === 'snow' ? 3 + ((index * 7) % 5) : 6 + ((index * 7) % 6)
        return <span key={index} data-kind={fall} style={{ left: `${(index * 37 + 5) % 100}%`, width: size, height: size, color: fall === 'snow' ? '#ffffff' : colours[index % 4], animationDuration: `${8 + (index % 5) * 1.3}s`, animationDelay: `${(index * 0.7) % 7}s` }} />
      })}
    </div>
  )
}
