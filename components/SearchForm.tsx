import SearchBox from '@/components/SearchBox'

export default function SearchForm({ id, className = '', onChoose }: { id: string; className?: string; onChoose?: () => void }) {
  return (
    <form action="/shop" role="search" className={className}>
      <SearchBox id={id} label="Search products" placeholder="Search sunscreen, CeraVe, diapers…" onChoose={onChoose} />
    </form>
  )
}
