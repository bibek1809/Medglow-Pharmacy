'use client'

import { siteConfig } from '@/lib/site-config'

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="wrap flex min-h-screen max-w-xl flex-col items-center justify-center py-20 text-center">
      <h1 className="text-3xl font-bold tracking-tight">This page did not load</h1>
      <p className="mt-3 text-muted-foreground">Please try again. If it still does not work, message us on WhatsApp and we will help you.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3"><button type="button" onClick={reset} className="btn btn-primary">Try again</button><a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-outline">WhatsApp us</a></div>
    </main>
  )
}
