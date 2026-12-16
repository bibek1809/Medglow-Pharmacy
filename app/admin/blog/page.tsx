import type { Metadata } from 'next'
import AdminBlog from '@/components/AdminBlog'

export const metadata: Metadata = { title: 'Blog' }

export default function Page() {
  return <AdminBlog />
}
