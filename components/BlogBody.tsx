import { Check, X } from 'lucide-react'
import { parseBody } from '@/lib/blog'

/** Shows the text of a post. Used on the website and in the admin preview. */
export default function BlogBody({ body }: { body: string }) {
  return (
    <div className="space-y-5 text-lg leading-relaxed [overflow-wrap:anywhere]">
      {parseBody(body).map((block, index) => {
        if (block.kind === 'heading') return <h2 key={index} className="!mt-10 text-2xl font-bold tracking-tight first:!mt-0">{block.text}</h2>
        if (block.kind === 'list') return <ul key={index} className="list-disc space-y-2 pl-6 marker:text-primary">{block.items.map((item, number) => <li key={number}>{item}</li>)}</ul>
        if (block.kind === 'myth') return (
          <div key={index} className="overflow-hidden rounded-2xl border border-border">
            <p className="flex gap-3 bg-muted p-4 sm:p-5"><X className="mt-1 size-5 shrink-0 text-red-700" aria-hidden="true" /><span><strong>Myth:</strong> {block.myth}</span></p>
            {block.truth && <p className="flex gap-3 p-4 sm:p-5"><Check className="mt-1 size-5 shrink-0 text-emerald-700" aria-hidden="true" /><span><strong>Truth:</strong> {block.truth}</span></p>}
          </div>
        )
        return <p key={index}>{block.text}</p>
      })}
    </div>
  )
}
