/** Shows at once after a tap in the menu, while the page is on its way. */
export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-4 motion-reduce:animate-none">
      <span className="sr-only">Loading…</span>
      <div className="h-9 w-48 rounded-xl bg-border" /><div className="h-24 rounded-2xl bg-border/70" /><div className="h-24 rounded-2xl bg-border/50" />
    </div>
  )
}
