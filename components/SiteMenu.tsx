'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Menu, Search, X } from 'lucide-react'
import { GoogleButton } from '@/components/AccountMenu'
import { Logo } from '@/components/BrandIcons'
import { useCart } from '@/components/CartProvider'
import SearchForm from '@/components/SearchForm'
import { siteConfig } from '@/lib/site-config'

const LINKS = [
  ['/shop/skin-care', 'Skin care'],
  ['/shop/baby-care', 'Baby care'],
  ['/brands', 'Brands'],
  ['/routine', 'Find my routine'],
  ['/camps', 'Health camps'],
  ['/services', 'Services'],
  ['/videos', 'Videos'],
  ['/how-to-order', 'How to order'],
  ['/track', 'Track order'],
  ['/contact', 'Contact'],
  ['/career', 'Career'],
]

/** The menu fills the whole screen. A real dialog keeps the keyboard inside and closes with Escape. */
export default function SiteMenu() {
  const { loginOn, user } = useCart() // the menu has its own search box, so small phones drop this button to fit the account button
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = overflow }
  }, [open])

  const show = (search: boolean) => {
    dialog.current?.showModal()
    setOpen(true)
    if (search) document.getElementById('menu-search')?.focus()
  }
  const close = () => dialog.current?.close()

  return (
    <>
      <button type="button" onClick={() => show(true)} aria-label="Search products" className={`flex size-11 items-center justify-center rounded-full border border-border bg-card transition-colors hover:bg-secondary md:hidden ${loginOn ? 'max-[420px]:hidden' : ''}`}><Search className="size-5" aria-hidden="true" /></button>
      <button type="button" onClick={() => show(false)} aria-haspopup="dialog" className="btn btn-primary order-last px-4"><Menu className="size-5" aria-hidden="true" /><span className="max-sm:sr-only">Menu</span></button>
      <dialog ref={dialog} aria-label="Menu" onClose={() => setOpen(false)} className="m-0 h-dvh max-h-none w-screen max-w-none bg-night p-0 text-white backdrop:bg-night">
        <div className="wrap flex min-h-full flex-col pb-10">
          <div className="flex h-16 items-center justify-between">
            <Logo dark />
            <button type="button" onClick={close} className="btn bg-white text-foreground hover:bg-secondary"><X className="size-5" aria-hidden="true" />Close</button>
          </div>
          <SearchForm id="menu-search" className="mt-4 max-w-xl" />
          {loginOn && (user ? <Link href="/account" onClick={close} className="btn mt-4 self-start bg-white text-foreground hover:bg-secondary">My orders and bookings</Link> : <GoogleButton className="mt-4 self-start" />)}
          <nav aria-label="All pages" className="my-auto py-8">
            <ul className="lg:columns-2 lg:gap-16">
              {LINKS.map(([href, label]) => <li key={href} className="break-inside-avoid border-b border-white/15"><Link href={href} onClick={close} className="block py-2.5 font-display text-xl font-semibold tracking-tight transition-colors hover:text-accent focus-visible:text-accent sm:py-3.5 sm:text-2xl">{label}</Link></li>)}
            </ul>
          </nav>
          <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-white/80">
            {[[siteConfig.whatsapp, 'WhatsApp'], [siteConfig.instagram, 'Instagram'], [siteConfig.tiktok, 'TikTok'], [siteConfig.map, 'Directions']].map(([href, label]) => <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-white">{label}</a>)}
            <a href={`tel:${siteConfig.phone}`} className="underline underline-offset-4 hover:text-white">{siteConfig.phoneLabel}</a>
          </div>
        </div>
      </dialog>
    </>
  )
}
