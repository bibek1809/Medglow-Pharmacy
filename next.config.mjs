/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.corenexis.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'hebbkx1anhila5yf.public.blob.vercel-storage.com',
        pathname: '/**',
      },
    ],
  },
  async redirects() {
    return [
      { source: '/careers', destination: '/career', permanent: true },
      { source: '/track', destination: '/how-to-order', permanent: false },
      // Products that were listed twice.
      { source: '/products/ad-antiacne-facewash', destination: '/products/ad-anti-acne-facewash', permanent: true },
      { source: '/products/aiwibi-nb-22-pcs', destination: '/products/aiwibi-nb22-pcs', permanent: true },
      { source: '/products/ethiglo-face-wash-70g', destination: '/products/ethiglo-facewash-70g', permanent: true },
      { source: '/products/glutafine-face-wash-70g', destination: '/products/glutafine-facewash-70g', permanent: true },
      { source: '/products/moiz-clea-nsing-lotion-400ml', destination: '/products/moiz-cleansing-lotion-400ml', permanent: true },
    ]
  },
  // Security headers are set in middleware.ts.
  poweredByHeader: false,
}

export default nextConfig
