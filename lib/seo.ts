import type { Metadata } from 'next'
import { siteConfig } from '@/lib/site-config'

/** Google shows about 155 characters of a description, so cut on a whole word. */
export function shorten(value: string, max = 155) {
  const text = value.replace(/\s+/g, ' ').trim()
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 30)).replace(/[\s,.;:–-]+$/, '')}…`
}

/** One place for title, description, canonical address and share preview of a public page. */
export function pageMetadata({ title, description, path, image, index = true }: { title: string; description: string; path: string; image?: string; index?: boolean }): Metadata {
  const summary = shorten(description)
  const url = `${siteConfig.url}${path === '/' ? '' : path}`
  const images = [image ? { url: image, alt: title } : { url: siteConfig.socialImage, width: 1200, height: 630, alt: `${siteConfig.name}, skin care and baby care in Dadhikot, Bhaktapur` }]
  return {
    title,
    description: summary,
    alternates: { canonical: url },
    openGraph: { title, description: summary, url, type: 'website', locale: 'en_NP', siteName: siteConfig.name, images },
    twitter: { card: image ? 'summary' : 'summary_large_image', title, description: summary, images: images.map((item) => item.url) },
    ...(index ? {} : { robots: { index: false, follow: true } }),
  }
}

export function breadcrumbSchema(steps: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: steps.map((step, index) => ({ '@type': 'ListItem', position: index + 1, name: step.name, item: `${siteConfig.url}${step.path}` })),
  }
}

export const pharmacySchema = {
  '@context': 'https://schema.org',
  '@type': 'Pharmacy',
  '@id': `${siteConfig.url}/#pharmacy`,
  name: siteConfig.name,
  description: 'Pharmacy in Dadhikot, Bhaktapur with skin care and baby care products, skin care guidance and blood sample collection.',
  url: siteConfig.url,
  logo: `${siteConfig.url}/icon-512.png`,
  image: `${siteConfig.url}${siteConfig.socialImage}`,
  vatID: siteConfig.vat,
  telephone: siteConfig.phone,
  email: siteConfig.email,
  currenciesAccepted: 'NPR',
  hasMap: siteConfig.map,
  address: { '@type': 'PostalAddress', streetAddress: 'Harsha Chowk, Dadhikot, Suryabinayak-4', addressLocality: 'Bhaktapur', addressRegion: 'Bagmati Province', postalCode: '44800', addressCountry: 'NP' },
  geo: { '@type': 'GeoCoordinates', latitude: 27.6662123, longitude: 85.3885867 },
  openingHoursSpecification: [{ '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '07:00', closes: '20:00' }],
  areaServed: ['Dadhikot', 'Suryabinayak', 'Bhaktapur', 'Kathmandu Valley'],
  sameAs: [siteConfig.instagram, siteConfig.tiktok],
}

export const websiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${siteConfig.url}/#website`,
  name: siteConfig.name,
  alternateName: 'MedGlow',
  url: siteConfig.url,
  inLanguage: 'en',
  publisher: { '@id': `${siteConfig.url}/#pharmacy` },
}
