'use client'

import { useEffect, useRef, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'

// Rings on the open Orders page until somebody accepts the order. Made for the shop computer, whose login gets no pop-ups.
const SWITCH_KEY = 'medglow-order-ring', QUIET_KEY = 'medglow-order-quiet'
const OPENS = 7, CLOSES = 20 // Nepal time. Orders of the night ring in the morning.
const isOpen = () => { const hour = new Date(Date.now() + 345 * 60_000).getUTCHours(); return hour >= OPENS && hour < CLOSES }

/** Five seconds: three bell strokes and a pause. It is played in a loop, so a tab in the background rings evenly too. */
function bell(sound: AudioContext) {
  const rate = sound.sampleRate, buffer = sound.createBuffer(1, rate * 5, rate), data = buffer.getChannelData(0)
  for (const [start, tone] of [[0, 880], [0.35, 1108.7], [0.7, 1318.5]]) {
    for (let step = 0; step < rate * 1.4; step += 1) {
      const time = step / rate
      data[Math.floor(start * rate) + step] += 0.3 * Math.min(1, time * 200) * Math.exp(-4 * time) * (Math.sin(2 * Math.PI * tone * time) + 0.4 * Math.sin(4 * Math.PI * tone * time))
    }
  }
  return buffer
}

/** `waiting`: the numbers of the orders that nobody has accepted. `standard`: on, until somebody switches it off on this device. */
export default function OrderRing({ waiting, standard }: { waiting: string[]; standard: boolean }) {
  const [on, setOn] = useState(false), [quiet, setQuiet] = useState<string[]>([]), [ready, setReady] = useState(false), [open, setOpen] = useState(true)
  const sound = useRef<AudioContext | null>(null)
  const unlock = () => {
    sound.current ||= new AudioContext()
    const audio = sound.current
    audio.onstatechange = () => setReady(audio.state === 'running')
    audio.resume().then(() => setReady(audio.state === 'running')).catch(() => undefined)
  }

  useEffect(() => {
    const saved = localStorage.getItem(SWITCH_KEY)
    setOn(saved ? saved === 'on' : standard)
    setQuiet((localStorage.getItem(QUIET_KEY) || '').split(',').filter(Boolean))
    const look = () => setOpen(isOpen())
    look()
    const timer = window.setInterval(look, 30_000)
    return () => window.clearInterval(timer)
  }, [standard])
  // Browsers allow sound only after somebody clicked on the page, so any click will do.
  useEffect(() => {
    if (!on || ready) return
    unlock()
    window.addEventListener('click', unlock)
    window.addEventListener('keydown', unlock)
    return () => { window.removeEventListener('click', unlock); window.removeEventListener('keydown', unlock) }
  }, [on, ready])
  useEffect(() => () => { sound.current?.close().catch(() => undefined); sound.current = null }, [])

  const fresh = waiting.filter((number) => !quiet.includes(number)).length
  const ringing = on && ready && open && fresh > 0
  useEffect(() => {
    const audio = sound.current
    if (!ringing || !audio) return
    const source = audio.createBufferSource()
    source.buffer = bell(audio); source.loop = true
    source.connect(audio.destination); source.start()
    return () => { source.stop(); source.disconnect() }
  }, [ringing])

  function change(value: boolean) {
    localStorage.setItem(SWITCH_KEY, value ? 'on' : 'off')
    setOn(value)
    if (value) unlock()
  }
  /** Only for the orders that wait now: the next new order rings again. */
  function hush() { localStorage.setItem(QUIET_KEY, waiting.join(',')); setQuiet(waiting) }

  const orders = `${fresh} new ${fresh === 1 ? 'order waits' : 'orders wait'}`
  return (
    <div className={`mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-2 text-sm print:hidden ${on && fresh > 0 ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-border bg-card'}`}>
      {on ? <Bell className="size-5 shrink-0" aria-hidden="true" /> : <BellOff className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      <p className="min-w-0 flex-1 basis-48">{!on ? 'The sound for new orders is off on this device.' : !ready ? <b>Click here once, so that this page may ring.</b> : fresh > 0 ? <><b>{orders}.</b> {open ? 'It rings until somebody accepts.' : 'It rings from 7 am.'}</> : 'This page rings when a new order comes. Keep it open.'}</p>
      {ringing && <button type="button" onClick={hush} className="btn btn-outline btn-small">Stop the sound</button>}
      <label className="flex min-h-11 cursor-pointer items-center gap-2"><input type="checkbox" checked={on} onChange={(event) => change(event.target.checked)} className="size-5 accent-primary" />Sound</label>
    </div>
  )
}
