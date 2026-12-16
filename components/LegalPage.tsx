import Link from '@/components/AppLink'
import SiteShell, { Breadcrumbs } from '@/components/SiteShell'

/** Layout shared by the terms and the privacy policy. */
export default function LegalPage({ title, updated, intro, sections, note, other }: { title: string; updated: string; intro: string; sections: { title: string; body: string }[]; note: string; other: { name: string; path: string } }) {
  return (
    <SiteShell>
      <article className="wrap max-w-3xl py-8 sm:py-12">
        <Breadcrumbs steps={[{ name: 'Home', path: '/' }, { name: title }]} />
        <h1 className="mt-5 display">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated: {updated}</p>
        <p className="mt-5 leading-relaxed text-muted-foreground">{intro}</p>
        <div className="mt-6 divide-y divide-border border-y border-border">
          {sections.map((section) => <section key={section.title} className="py-6"><h2 className="text-lg font-semibold">{section.title}</h2><p className="mt-2 leading-relaxed text-muted-foreground">{section.body}</p></section>)}
        </div>
        <p className="note-ok mt-6 leading-relaxed">{note}</p>
        <p className="mt-6"><Link href={other.path} className="text-link">{other.name}</Link></p>
      </article>
    </SiteShell>
  )
}
