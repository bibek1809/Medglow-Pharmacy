'use client'

import Link from '@/components/AppLink'
import { useEffect, useRef, useState } from 'react'
import { Copy, IdCard, LayoutDashboard, LogOut, Package } from 'lucide-react'
import { GoogleIcon } from '@/components/BrandIcons'
import { useCart, type CartLine } from '@/components/CartProvider'

/** Google does not allow its sign-in page inside the TikTok, Instagram and Facebook apps. */
export function isInsideSocialApp() {
  return typeof navigator !== 'undefined' && /Instagram|FBAN|FBAV|FB_IAB|musical_ly|TikTok|Bytedance|BytedanceWebview/i.test(navigator.userAgent)
}

/** A plain link, so it also works before the page has finished loading. */
export function GoogleButton({ checkout = false, className = '' }: { checkout?: boolean; className?: string }) {
  const [next, setNext] = useState('/')
  useEffect(() => {
    const url = new URL(window.location.href)
    url.searchParams.delete('login')
    if (checkout) url.searchParams.set('checkout', '1')
    setNext(`${url.pathname}${url.search}`)
  }, [checkout])
  return <a href={`/auth/login?next=${encodeURIComponent(next)}`} rel="nofollow" className={`btn border-input bg-white text-foreground hover:bg-secondary ${className}`}><GoogleIcon className="size-5" />Continue with Google</a>
}

/** Inside a social app: the way to Chrome or Safari, where signing in works. The cart goes along in the address. */
export function OpenInBrowser({ lines = [] }: { lines?: CartLine[] }) {
  const [copied, setCopied] = useState(false)
  const path = lines.length ? `?checkout=1&cart=${lines.map((line) => `${line.product.slug}:${line.quantity}`).join(',')}` : window.location.pathname.slice(1)
  const address = `${window.location.origin}/${path}`
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setCopied(true) } catch { window.prompt('Copy this address and open it in Chrome or Safari', address) }
  }
  return (
    <div className="space-y-3 text-sm leading-relaxed">
      <p className="text-muted-foreground">Google sign-in does not work inside this app. Open this page in Chrome or Safari to sign in.{lines.length > 0 && ' Your cart comes with you.'}</p>
      {/Android/i.test(navigator.userAgent) && <a href={`intent://${window.location.host}/${path}#Intent;scheme=https;package=com.android.chrome;end`} className="btn btn-primary w-full">Open in Chrome</a>}
      <button type="button" onClick={copy} className="btn btn-outline w-full"><Copy className="size-4" aria-hidden="true" />{copied ? 'Link copied. Paste it in your browser.' : 'Copy the link'}</button>
    </div>
  )
}

export default function AccountMenu() {
  const { loginOn, user, signOut, leaving } = useCart()
  const menu = useRef<HTMLDetailsElement>(null)
  // Closes after a finished tap outside, never during a tap inside: on a phone the tap then landed on the page below.
  useEffect(() => {
    const close = (event: Event) => { if (menu.current?.open && !menu.current.contains(event.target as Node)) menu.current.open = false }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && menu.current) menu.current.open = false }
    document.addEventListener('click', close); document.addEventListener('focusin', close); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('click', close); document.removeEventListener('focusin', close); document.removeEventListener('keydown', escape) }
  }, [])
  if (!loginOn) return null
  return (
    <details ref={menu} className="group relative">
      <summary aria-label={user ? `Your account, ${user.name || user.email}` : 'Sign in'} className="flex h-11 min-w-11 list-none items-center justify-center gap-2 whitespace-nowrap rounded-full border border-border bg-card text-sm font-semibold transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
        {user ? <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold uppercase text-primary-foreground">{(user.name || user.email).slice(0, 1)}</span> : <><GoogleIcon className="size-5 sm:ml-4" /><span className="pr-4 max-sm:sr-only">Sign in</span></>}
      </summary>
      <div className="absolute right-0 top-[calc(100%+0.5rem)] z-40 w-72 rounded-2xl border border-border bg-card p-5 text-sm shadow-xl max-sm:fixed max-sm:inset-x-4 max-sm:top-[4.5rem] max-sm:w-auto">
        {user ? <>
          <p className="font-semibold">{user.name || 'Signed in'}</p><p className="break-all text-muted-foreground">{user.email}</p>
          <p className="mt-3 text-muted-foreground">Your cart is saved. You will see it on any phone or computer where you sign in.</p>
          {user.admin && <a href="/admin" className="btn btn-primary mt-4 w-full"><LayoutDashboard className="size-4" aria-hidden="true" />Admin portal</a>}
          {user.staff && <a href="/staff" className="btn btn-primary mt-4 w-full"><IdCard className="size-4" aria-hidden="true" />My staff page</a>}
          <Link href="/account" className="btn btn-primary mt-4 w-full"><Package className="size-4" aria-hidden="true" />My orders and bookings</Link>
          <button type="button" onClick={signOut} disabled={leaving} className="btn btn-outline mt-2 w-full"><LogOut className="size-4" aria-hidden="true" />{leaving ? 'Signing out…' : 'Sign out'}</button>
        </> : <>
          <p className="font-semibold">Sign in with Google</p>
          <p className="mt-1 text-muted-foreground">Sign in to order, keep your cart on every device and book a health camp.</p>
          {isInsideSocialApp() ? <div className="mt-4"><OpenInBrowser /></div> : <GoogleButton className="mt-4 w-full" />}
        </>}
      </div>
    </details>
  )
}
