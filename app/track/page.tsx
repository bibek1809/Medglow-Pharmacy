import type { Metadata } from 'next'
import TrackOrder from '@/components/TrackOrder'

export const metadata: Metadata = {
  title: 'Track your order | MedGlow Pharmacy',
  description: 'Check the status of your MedGlow Pharmacy website order.',
  robots: { index: false, follow: true },
}

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams
  return <TrackOrder initialOrder={typeof order === 'string' ? order.slice(0, 30) : ''} />
}
