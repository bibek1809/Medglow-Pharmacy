import GlowMayaChatbot from '@/components/GlowMayaChatbot'
import WhatsAppFloat from '@/components/WhatsAppFloat'
import { siteConfig } from '@/lib/site-config'
import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'] })
const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: 'MedGlow Pharmacy | Premium Skincare, Baby Care & Wellness - Dadhikot, Nepal',
  description: 'MedGlow Pharmacy delivers premium skincare, baby care essentials, blood tests, and trusted wellness consultation in Dadhikot. Order securely through WhatsApp, Instagram, or TikTok.',
  keywords: 'pharmacy dadhikot, skincare consultation nepal, blood test services nepal, baby care products nepal, COSRX nepal, CeraVe nepal, wellness pharmacy, WhatsApp order, TikTok pharmacy updates, Instagram pharmacy',
  authors: [{ name: 'MedGlow Pharmacy' }],
  creator: 'MedGlow Pharmacy',
  publisher: 'MedGlow Pharmacy',
  robots: 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1',
  openGraph: {
    title: 'MedGlow Pharmacy | Premium Skincare & Wellness - Dadhikot',
    description: 'Professional pharmacy with dermatologist-recommended skincare brands, baby care essentials, and reliable wellness services in Dadhikot, Nepal.',
    type: 'website',
    locale: 'en_NP',
    siteName: 'MedGlow Pharmacy',
    url: siteConfig.url,
    images: [{ url: siteConfig.socialImage, width: 1200, height: 630, alt: 'MedGlow Pharmacy — skincare, baby care and pharmacy services in Dadhikot' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MedGlow Pharmacy | Premium Skincare & Wellness',
    description: 'Shop authentic skincare, baby care and wellness essentials from MedGlow Pharmacy in Dadhikot, Nepal.',
    images: [siteConfig.socialImage],
  },
  alternates: {
    canonical: siteConfig.url,
  },
  icons: { icon: '/icon.svg', apple: '/apple-icon.png' },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f1f5f9' },
    { media: '(prefers-color-scheme: dark)', color: '#0f172a' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} bg-background`}>
      <body className="font-sans antialiased">
        {children}
        <WhatsAppFloat />
        <GlowMayaChatbot />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
