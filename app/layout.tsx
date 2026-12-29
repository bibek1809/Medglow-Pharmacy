import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist, Montserrat } from 'next/font/google'
import CartProvider from '@/components/CartProvider'
import CustomerExtras from '@/components/CustomerExtras'
import SiteCounter from '@/components/SiteCounter'
import { isGoogleLoginOnPage } from '@/lib/account'
import { siteConfig } from '@/lib/site-config'
import './globals.css'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin'], display: 'swap' })
const montserrat = Montserrat({ variable: '--font-montserrat', subsets: ['latin'], display: 'swap' })

// Every page sets its own title, description and canonical address through lib/seo.ts.
export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: 'MedGlow Pharmacy Bhaktapur | Skin Care and Baby Care in Nepal', template: '%s | MedGlow Pharmacy' },
  description: 'Skin care and baby care with prices in Nepali rupees. Order online from MedGlow Pharmacy in Dadhikot, Bhaktapur.',
  applicationName: siteConfig.name,
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-snippet': -1, 'max-image-preview': 'large', 'max-video-preview': -1 } },
  formatDetection: { telephone: false },
  icons: { icon: '/favicon-48.png', apple: '/apple-icon.png' },
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
}

export const viewport: Viewport = { colorScheme: 'light', themeColor: '#46575e', width: 'device-width', initialScale: 1 }

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${montserrat.variable}`}>
      <body className="font-sans antialiased">
        <CartProvider loginOn={await isGoogleLoginOnPage()}>{children}<CustomerExtras /><SiteCounter /></CartProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
