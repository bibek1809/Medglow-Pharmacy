'use client'

import { usePathname } from 'next/navigation'
import { useEffect } from 'react'
import GlowMayaChatbot from '@/components/GlowMayaChatbot'

// These used to be parts of the home page. Old links and bookmarks still work.
const OLD_LINKS: Record<string, string> = { '#admin': '/admin', '#videos': '/videos', '#routine': '/routine', '#brands': '/brands', '#store': '/contact', '#services': '/services', '#order': '/how-to-order', '#careers': '/career', '#in-stock': '/shop' }

/** The chat assistant is for customers, so it stays out of the admin area. */
export default function CustomerExtras() {
  const pathname = usePathname()
  useEffect(() => {
    const page = OLD_LINKS[window.location.hash]
    if (page && window.location.pathname === '/') window.location.replace(page)
  }, [])
  return /^\/(admin|staff)(\/|$)/.test(pathname || '') ? null : <GlowMayaChatbot />
}
