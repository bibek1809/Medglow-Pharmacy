import type { MetadataRoute } from 'next'
import { siteConfig } from '@/lib/site-config'

// Private pages carry a "noindex" tag as well. Nothing secret is listed here on purpose: this file is public.
export default function robots(): MetadataRoute.Robots {
  return { rules: [
    { userAgent: '*', allow: '/', disallow: ['/api/', '/auth/'] },
    // Programs that copy whole websites for marketing tools. They bring no customers and use up the free Vercel plan.
    { userAgent: ['AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'BLEXBot', 'DataForSeoBot', 'PetalBot', 'Bytespider', 'serpstatbot'], disallow: '/' },
  ], sitemap: `${siteConfig.url}/sitemap.xml` }
}
