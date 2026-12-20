// The promise, in parts. Marked parts get a gold pen stroke: a line under them or a ring around them.
const PARTS: { text: string; mark?: 'line' | 'ring' }[] = [
  { text: 'Products from' },
  { text: 'brands we trust,', mark: 'line' },
  { text: 'clear' },
  { text: 'prices', mark: 'ring' },
  { text: 'in Nepali rupees, and' },
  { text: 'honest advice', mark: 'line' },
  { text: 'when you are not sure what suits your skin.' },
]

const TOTAL = PARTS.reduce((sum, part) => sum + part.text.split(' ').length, 0)

/** A short promise. Its words fill in while it scrolls past, and the gold pen strokes draw themselves after them. */
export default function OurPromise() {
  let count = 0
  // Spaces sit between the word boxes, never inside them, so no space gets lost at the edge of a marked part.
  const words = (text: string) => text.split(' ').flatMap((word, place) => {
    const index = count++
    const box = <span key={index} className="promise-word" style={{ '--p': index / TOTAL } as React.CSSProperties}>{word}</span>
    return place ? [' ', box] : [box]
  })
  return (
    <section className="wrap py-16 sm:py-24" aria-label="Our promise">
      <p className="promise mx-auto max-w-4xl text-balance text-center font-display text-[1.65rem] font-semibold leading-[1.35] tracking-[-0.02em] text-primary sm:text-4xl sm:leading-[1.3]">
        {PARTS.map(({ text, mark }, index) => [index ? ' ' : '', mark ? (
          <span key={index} className="relative inline-block whitespace-nowrap">
            {words(text)}
            {mark === 'line'
              ? <svg aria-hidden="true" viewBox="0 0 200 20" preserveAspectRatio="none" className="pointer-events-none absolute -bottom-1.5 left-0 h-3 w-full overflow-visible sm:h-4"><path pathLength={1} d="M3 13C40 7 90 6 130 8S185 11 197 7" className="promise-pen" style={{ '--p': (count - 1) / TOTAL } as React.CSSProperties} /></svg>
              : <svg aria-hidden="true" viewBox="0 0 200 80" preserveAspectRatio="none" className="pointer-events-none absolute -left-3 -top-2 h-[calc(100%+1rem)] w-[calc(100%+1.2rem)] overflow-visible"><path pathLength={1} d="M120 6C60 2 8 16 6 42S70 78 120 74 196 52 192 32 140 4 90 10" className="promise-pen" style={{ '--p': (count - 1) / TOTAL } as React.CSSProperties} /></svg>}
          </span>
        ) : <span key={index}>{words(text)}</span>])}
      </p>
    </section>
  )
}
