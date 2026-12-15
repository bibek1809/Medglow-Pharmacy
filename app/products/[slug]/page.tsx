import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getProductBySlug } from '@/lib/products'
import { formatNPR } from '@/lib/product-types'
import { siteConfig } from '@/lib/site-config'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) return { title: 'Product not found | MedGlow Pharmacy' }
  return { title: `${product.name} | MedGlow Pharmacy`, description: product.description, alternates: { canonical: `https://medglowpharmacy.com/products/${product.slug}` }, openGraph: { title: product.name, description: product.description, images: product.image ? [product.image] : [] } }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) notFound()
  const message = encodeURIComponent(`Namaste MedGlow Pharmacy, I would like to ask about ${product.name} (${formatNPR(product.price)}). Please confirm availability.`)
  return <main className="min-h-screen bg-background text-foreground"><header className="border-b border-border"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5"><Link href="/" className="font-semibold">MedGlow Pharmacy</Link><nav className="flex gap-5 text-sm"><Link href="/shop">Shop</Link><Link href="/">Home</Link></nav></div></header><article className="mx-auto grid max-w-6xl gap-10 px-4 py-10 md:grid-cols-2 md:py-16"><div className="overflow-hidden rounded-3xl bg-muted"><img src={product.image || '/placeholder.jpg'} alt={product.name} className="aspect-square size-full object-cover" /></div><div className="flex flex-col justify-center"><Link href="/shop" className="text-sm text-muted-foreground hover:text-foreground">← Back to shop</Link><p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-primary">{product.brand} · {product.category.replace('-', ' ')}</p><h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance">{product.name}</h1><p className="mt-5 text-2xl font-semibold">{formatNPR(product.price)}</p><p className="mt-6 leading-relaxed text-muted-foreground">{product.description}</p><p className="mt-4 text-sm text-muted-foreground">Online product information is general only. Please confirm suitability, stock and final price with our pharmacy team.</p><a href={`${siteConfig.whatsapp}?text=${message}`} target="_blank" rel="noreferrer" className="mt-8 inline-flex w-fit rounded-xl bg-primary px-6 py-3.5 font-semibold text-primary-foreground">Ask about this product on WhatsApp</a><div className="mt-10 border-t border-border pt-5 text-sm text-muted-foreground">Prescription items require a valid prescription and in-person pharmacist review.</div></div></article></main>
}
