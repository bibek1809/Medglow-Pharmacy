import type { Metadata } from 'next'
import AdminChats from '@/components/AdminChats'

export const metadata: Metadata = { title: 'Social media' }

export default async function Page({ searchParams }: { searchParams: Promise<{ chat?: string | string[] }> }) {
  const { chat } = await searchParams
  return <AdminChats first={typeof chat === 'string' ? chat : ''} />
}
