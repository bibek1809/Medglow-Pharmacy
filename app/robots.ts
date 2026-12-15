import type { MetadataRoute } from 'next'
import { siteConfig } from '@/lib/site-config'

// Private pages carry a "noindex" tag as well. Nothing secret is listed here on purpose: this file is public.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/auth/'] }], sitemap: `${siteConfig.url}/sitemap.xml` }
}
