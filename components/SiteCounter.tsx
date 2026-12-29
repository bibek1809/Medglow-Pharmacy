'use client'

import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { useCart } from '@/components/CartProvider'
import { countOnSite, rememberTeamBrowser, sendCounts } from '@/lib/site-count'

const isTeamPage = (path: string) => /^\/(admin|staff)(\/|$)/.test(path)

/** Counts page views without cookies and without knowing who visits. See lib/site-count.ts. */
export default function SiteCounter() {
  const pathname = usePathname() || '/'
  const { user } = useCart()
  const last = useRef('')
  useEffect(() => {
    if (last.current === pathname) return
    last.current = pathname
    if (!isTeamPage(pathname)) countOnSite('page', pathname)
  }, [pathname])
  useEffect(() => { if (user?.admin || user?.staff) rememberTeamBrowser() }, [user])
  useEffect(() => {
    const leave = () => { if (document.visibilityState === 'hidden') sendCounts() }
    const click = (event: MouseEvent) => { if (event.target instanceof Element && event.target.closest('a[href*="wa.me/"]') && !event.target.closest('dialog') && !isTeamPage(window.location.pathname)) countOnSite('chat') }
    document.addEventListener('visibilitychange', leave)
    window.addEventListener('pagehide', sendCounts)
    document.addEventListener('click', click, true)
    return () => { document.removeEventListener('visibilitychange', leave); window.removeEventListener('pagehide', sendCounts); document.removeEventListener('click', click, true) }
  }, [])
  return null
}
