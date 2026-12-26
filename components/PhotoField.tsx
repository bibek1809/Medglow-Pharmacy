'use client'

import { useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { errorText, sendPhoto } from '@/lib/admin-client'

/** Choose a photo, see it, or take it off. Used for products, brands and notices. */
export default function PhotoField({ label, value, shown = value, removable = true, onChange, onError }: { label: string; value: string; shown?: string; removable?: boolean; onChange: (url: string) => void; onError: (message: string) => void }) {
  const [busy, setBusy] = useState(false)
  const upload = async (file?: File) => {
    if (!file) return
    setBusy(true); onError('')
    try { onChange(await sendPhoto(file)) } catch (problem) { onError(errorText(problem)) } finally { setBusy(false) }
  }
  return (
    <div>
      <p className="label">{label}</p>
      <div className="mt-1.5 flex items-center gap-4">
        <span className="flex size-32 shrink-0 sm:size-40 items-center justify-center overflow-hidden rounded-xl border border-border bg-white">{shown ? <img src={shown} alt="Chosen photo" className="size-full object-contain" /> : <ImagePlus className="size-7 text-muted-foreground" aria-hidden="true" />}</span>
        <div className="flex flex-wrap gap-2">
          <label className={`btn btn-outline btn-small cursor-pointer focus-within:outline-2 focus-within:outline-ring ${busy ? 'opacity-50' : ''}`}>{busy ? 'Uploading…' : shown ? 'Change photo' : 'Choose photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { upload(event.target.files?.[0]); event.currentTarget.value = '' }} className="sr-only" /></label>
          {value && removable && <button type="button" onClick={() => onChange('')} className="btn btn-danger btn-small">Remove</button>}
        </div>
      </div>
    </div>
  )
}
