'use client'

import { useEffect, useState } from 'react'
import { LogOut, User } from 'lucide-react'
import { GoogleIcon } from '@/components/BrandIcons'
import { useCart } from '@/components/CartProvider'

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

export default function AccountMenu() {
  const { loginOn, user, signOut } = useCart()
  if (!loginOn) return null
  return (
    <details className="group relative" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false }}>
      <summary aria-label={user ? `Your account, ${user.name || user.email}` : 'Sign in'} className="flex size-11 list-none items-center justify-center rounded-full border border-border bg-card transition-colors hover:bg-secondary [&::-webkit-details-marker]:hidden">
        {user ? <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold uppercase text-primary-foreground">{(user.name || user.email).slice(0, 1)}</span> : <User className="size-5" aria-hidden="true" />}
      </summary>
      <div className="absolute right-0 top-[calc(100%+0.5rem)] z-40 w-72 rounded-2xl border border-border bg-card p-5 text-sm shadow-xl max-sm:fixed max-sm:inset-x-4 max-sm:top-[4.5rem] max-sm:w-auto">
        {user ? <>
          <p className="font-semibold">{user.name || 'Signed in'}</p><p className="break-all text-muted-foreground">{user.email}</p>
          <p className="mt-3 text-muted-foreground">Your cart is saved. You will see it on any phone or computer where you sign in.</p>
          <button type="button" onClick={signOut} className="btn btn-outline mt-4 w-full"><LogOut className="size-4" aria-hidden="true" />Sign out</button>
        </> : <>
          <p className="font-semibold">Sign in to keep your cart</p>
          <p className="mt-1 text-muted-foreground">Your cart will follow you to any phone or computer.</p>
          {isInsideSocialApp() ? <p className="note-ok mt-4">Google sign-in does not work inside this app. Open medglowpharmacy.com.np in Chrome or Safari to sign in. You can still order here.</p> : <GoogleButton className="mt-4 w-full" />}
        </>}
      </div>
    </details>
  )
}
