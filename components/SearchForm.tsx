import { Search } from 'lucide-react'

export default function SearchForm({ id, className = '' }: { id: string; className?: string }) {
  return (
    <form action="/shop" role="search" className={className}>
      <div className="relative">
        <label htmlFor={id} className="sr-only">Search products</label>
        <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input id={id} name="q" type="search" maxLength={80} placeholder="Search sunscreen, CeraVe, diapers…" className="field mt-0 rounded-full pl-11" />
      </div>
    </form>
  )
}
