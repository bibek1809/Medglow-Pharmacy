'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'

/** A short silent 3D animation from /public/scenes. It loads and plays only while it is on the screen. */
export default function SceneVideo({ name, label, width, height, className = '' }: { name: string; label: string; width: number; height: number; className?: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const stopped = useRef(false) // the visitor pressed pause

  useEffect(() => {
    const element = video.current
    if (!element) return
    stopped.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !stopped.current) element.play().catch(() => { /* the still picture stays */ })
      else element.pause()
    }, { threshold: 0.2 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const toggle = () => {
    const element = video.current
    if (!element) return
    stopped.current = !element.paused
    if (element.paused) element.play().catch(() => {})
    else element.pause()
  }
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <video ref={video} src={`/scenes/${name}.mp4`} poster={`/scenes/${name}.jpg`} width={width} height={height} aria-label={label} muted loop playsInline preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} className="size-full object-cover" />
      <button type="button" onClick={toggle} aria-label={playing ? 'Stop the animation' : 'Play the animation'} className="absolute bottom-3 right-3 flex size-10 items-center justify-center rounded-full bg-black/35 text-white transition-colors hover:bg-black/55">{playing ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}</button>
    </div>
  )
}
