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
    ]
  },
  // Security headers are set in middleware.ts.
  poweredByHeader: false,
}

export default nextConfig
