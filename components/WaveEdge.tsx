// Four crests over 2880 units. The picture is twice as wide as the screen, so sliding it by half fits seamlessly.
const WAVE = 'M0 0V34C180 34 180 60 360 60S540 34 720 34 900 60 1080 60 1260 34 1440 34 1620 60 1800 60 1980 34 2160 34 2340 60 2520 60 2700 34 2880 34V0Z'

/** A soft liquid edge under the hero. It sways while the page scrolls, like cream poured from the dark band above. */
export default function WaveEdge() {
  return (
    <div aria-hidden="true" className="wave-edge relative -mt-px h-10 overflow-clip sm:h-14">
      <svg viewBox="0 0 2880 64" preserveAspectRatio="none" className="wave-back absolute inset-y-0 left-0 h-full w-[200%] translate-y-[14%] fill-accent/45"><path d={WAVE} /></svg>
      <svg viewBox="0 0 2880 64" preserveAspectRatio="none" className="wave-front absolute inset-y-0 left-0 h-full w-[200%] fill-night"><path d={WAVE} /></svg>
    </div>
  )
}
