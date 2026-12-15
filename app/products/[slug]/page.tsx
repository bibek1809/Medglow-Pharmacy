import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import ProductCardArt from '@/components/ProductCardArt'
import { getProductBySlug } from '@/lib/products'
import { formatNPR } from '@/lib/product-types'
import { siteConfig } from '@/lib/site-config'

export const dynamic = 'force-dynamic'

function departmentLabel(department: string) {
  return department === 'baby-care' ? 'Baby Care' : 'Skin Care'
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) return { title: 'Product not found | MedGlow Pharmacy' }
  return {
    title: `${product.name} | MedGlow Pharmacy`,
    description: product.description,
    alternates: { canonical: `${siteConfig.url}/products/${product.slug}` },
    openGraph: { title: product.name, description: product.description, images: product.image ? [product.image] : [] },
  }
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const product = await getProductBySlug(slug)
  if (!product) notFound()
  const message = encodeURIComponent(`Namaste MedGlow Pharmacy, I would like to ask about ${product.name} (${formatNPR(product.price, product.currency)}). Please confirm availability.`)
  const productSchema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    ...(product.image ? { image: [new URL(product.image, siteConfig.url).toString()] } : {}),
    ...(product.brand ? { brand: { '@type': 'Brand', name: product.brand } } : {}),
    category: `${departmentLabel(product.department)}${product.category ? ` > ${product.category}` : ''}`,
    ...(product.price !== null ? { offers: { '@type': 'Offer', priceCurrency: product.currency, price: product.price, availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', url: `${siteConfig.url}/products/${product.slug}` } } : {}),
  }

  return <main className="min-h-screen bg-background text-foreground">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema).replace(/</g, '\\u003c') }} />
    <header className="border-b border-border"><div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5"><Link href="/" className="font-semibold">MedGlow Pharmacy</Link><nav aria-label="Main navigation" className="flex gap-5 text-sm"><Link href="/shop">Shop</Link><Link href="/">Home</Link><a href={siteConfig.whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a></nav></div></header>
    <article className="mx-auto grid max-w-6xl gap-10 px-4 py-10 md:grid-cols-2 md:py-16">
      <div className="overflow-hidden rounded-3xl bg-muted">{product.image ? <img src={product.image} alt={product.name} className="aspect-square size-full bg-white object-contain" /> : <ProductCardArt product={product} large />}{product.imageSource && <p className="px-4 py-2 text-xs text-muted-foreground">Photo: <a href={product.imageSource} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Open Beauty Facts</a> contributors, CC BY-SA 3.0. Packaging may vary.</p>}</div>
      <div className="flex flex-col justify-center"><Link href="/shop" className="text-sm text-muted-foreground hover:text-foreground">← Back to shop</Link><p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-primary">{product.brand || 'MedGlow selection'} · {departmentLabel(product.department)}{product.category ? ` · ${product.category}` : ''}</p><h1 className="mt-3 text-4xl font-semibold tracking-tight text-balance">{product.name}</h1><p className="mt-5 text-2xl font-semibold">{formatNPR(product.price, product.currency)}</p>{product.size && <p className="mt-2 text-sm text-muted-foreground">Size: {product.size}</p>}<p className="mt-6 leading-relaxed text-muted-foreground">{product.description}</p>{product.keyIngredients && <section className="mt-5"><h2 className="text-sm font-semibold">Key ingredients</h2><p className="mt-1 leading-relaxed text-muted-foreground">{product.keyIngredients}</p></section>}{product.howToUse && <section className="mt-5"><h2 className="text-sm font-semibold">How to use</h2><p className="mt-1 leading-relaxed text-muted-foreground">{product.howToUse}</p></section>}<p className="mt-5 text-sm text-muted-foreground">Product information is general only. Please check the product label and confirm suitability, current stock and final price with our pharmacy team.</p><a href={`${siteConfig.whatsapp}?text=${message}`} target="_blank" rel="noopener noreferrer" className="mt-8 inline-flex w-fit rounded-xl bg-primary px-6 py-3.5 font-semibold text-primary-foreground">Ask about this product on WhatsApp</a>{product.inStock && product.price !== null && <Link href={`/shop?q=${encodeURIComponent(product.name)}`} className="mt-3 inline-flex w-fit rounded-xl border border-border px-6 py-3 text-sm font-semibold hover:bg-muted">Order online from the shop</Link>}<div className="mt-10 border-t border-border pt-5 text-sm text-muted-foreground">Prescription items require a valid prescription and in-person pharmacist review.</div></div>
    </article>
  </main>
}
