import type { MetadataRoute } from 'next'
import { siteConfig } from '@/lib/site-config'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: 'MedGlow',
    description: 'Skin care and baby care from Dadhikot, Bhaktapur.',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#46575e',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }],
  }
}
