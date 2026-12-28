'use client'

import { useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, ImagePlus, X } from 'lucide-react'
import type { AdminProduct } from '@/lib/product-types'

/** Only a photo that was chosen here can be taken off. The website finds photos in storage by their file name again. */
export const canRemovePhoto = (image: string) => Boolean(image) && !image.startsWith('/product-photo/products/') && !/^\/products(_uploaded)?\//.test(image)

type Props = { product: AdminProduct; place: string; busy: boolean; error: string; onStep: ((step: 1 | -1) => void) | null; onPhoto: (file: File) => void; onRemove: () => void; onEdit: () => void; onClose: () => void }

/** The product picture in full size, with the next and previous product one tap away. */
export default function AdminPhotoViewer({ product, place, busy, error, onStep, onPhoto, onRemove, onEdit, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  const step = (amount: 1 | -1) => { if (!busy) onStep?.(amount) }
  return (
    <dialog ref={dialog} aria-labelledby="photo-title" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close() }} onKeyDown={(event) => { if (event.key === 'ArrowRight') step(1); if (event.key === 'ArrowLeft') step(-1) }} className="m-auto max-h-[94dvh] w-[min(94vw,34rem)] rounded-3xl bg-card p-0 text-foreground backdrop:bg-black/60">
      <div className="p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0"><h2 id="photo-title" className="text-lg font-semibold leading-snug">{product.name}</h2><p className="text-sm text-muted-foreground">{place}</p></div>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Close" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted"><X className="size-5" /></button>
        </div>
        <div className="relative mt-4 flex h-[min(56dvh,26rem)] items-center justify-center rounded-2xl border border-border bg-white">
          {product.photo ? <img key={product.photo} src={product.photo} alt={`Photo of ${product.name}`} className="max-h-full max-w-full object-contain p-3" /> : <p className="flex flex-col items-center gap-2 text-muted-foreground"><ImagePlus className="size-10" strokeWidth={1.5} aria-hidden="true" />No photo yet</p>}
          {onStep && <><button type="button" onClick={() => step(-1)} disabled={busy} aria-label="Previous product" className="absolute left-2 flex size-11 items-center justify-center rounded-full border border-border bg-card shadow hover:bg-muted"><ChevronLeft className="size-5" /></button><button type="button" onClick={() => step(1)} disabled={busy} aria-label="Next product" className="absolute right-2 flex size-11 items-center justify-center rounded-full border border-border bg-card shadow hover:bg-muted"><ChevronRight className="size-5" /></button></>}
        </div>
        {error && <p role="alert" className="note-error mt-4">{error}</p>}
        <div data-edit className="mt-4 flex flex-wrap gap-2">
          <label className={`btn btn-primary cursor-pointer focus-within:outline-2 focus-within:outline-ring ${busy ? 'opacity-50' : ''}`}><ImagePlus className="size-4" aria-hidden="true" />{busy ? 'Saving…' : product.photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) onPhoto(file); event.currentTarget.value = '' }} className="sr-only" /></label>
          <button type="button" onClick={onEdit} disabled={busy} className="btn btn-outline">Edit product</button>
          {canRemovePhoto(product.image) && <button type="button" onClick={onRemove} disabled={busy} className="btn btn-danger">Remove photo</button>}
        </div>
      </div>
    </dialog>
  )
}
