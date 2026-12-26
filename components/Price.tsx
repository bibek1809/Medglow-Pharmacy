import { formatNPR, type Product } from '@/lib/product-types'

/** The price. During a festival the normal price is crossed out next to it, with what the customer saves. */
export default function Price({ product, large = false }: { product: Pick<Product, 'price' | 'oldPrice' | 'currency'>; large?: boolean }) {
  const { price, oldPrice, currency } = product
  if (price === null || !oldPrice || oldPrice <= price) return <>{formatNPR(price, currency)}</>
  return (
    <span className="relative inline-flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
      <span><span className="sr-only">Offer price </span>{formatNPR(price, currency)}</span>
      <s className={`font-normal text-muted-foreground ${large ? 'text-lg' : 'text-sm'}`}><span className="sr-only">Normal price </span>{formatNPR(oldPrice, currency)}</s>
      <span className={`whitespace-nowrap rounded-full bg-[#c0262d] font-semibold text-white ${large ? 'px-2.5 py-1 text-sm' : 'px-2 py-0.5 text-xs'}`}>Save {formatNPR(oldPrice - price, currency)}</span>
    </span>
  )
}
