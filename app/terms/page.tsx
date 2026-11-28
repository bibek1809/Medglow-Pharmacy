import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Terms of Service | MedGlow Pharmacy',
  description: 'Review the terms for using the MedGlow Pharmacy website and contacting our team.',
  alternates: { canonical: 'https://medglowpharmacy.com.np/terms' },
}

const sections = [
  { title: 'Using this website', body: 'You agree to use this website lawfully and respectfully. Do not attempt to disrupt the site, access systems or data without permission, or submit information that is false, harmful, or unlawful.' },
  { title: 'Information is not a diagnosis', body: 'Website content and chat responses are for general information only. They are not a substitute for examination, diagnosis, treatment, or individualized advice from a licensed healthcare professional. Always read product labels and ask a pharmacist or clinician if you are unsure whether a product is appropriate for you.' },
  { title: 'Products, availability, and inquiries', body: 'Product information and availability may change without notice. Submitting an inquiry does not create an order or guarantee that an item is in stock. Any purchase, delivery, or service arrangement is confirmed separately by MedGlow Pharmacy.' },
  { title: 'External services and links', body: 'This site may link to third-party websites or messaging platforms. Those services are operated independently, and their own terms and privacy policies apply when you use them.' },
  { title: 'Website content and availability', body: 'We aim to keep information useful and current, but make no guarantee that all content is complete, error-free, or continuously available. To the extent permitted by applicable law, MedGlow Pharmacy is not responsible for indirect loss arising from reliance on general website information or temporary service interruptions.' },
  { title: 'Updates and contact', body: 'We may update these terms as our services or legal requirements change. Continued use of the website after an update means you accept the revised terms. Questions can be sent to pharmacymedglow@gmail.com or +977 9763259854.' },
]

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-800 sm:px-6 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <Link href="/" className="text-sm font-semibold text-emerald-800 hover:text-emerald-700">← MedGlow Pharmacy</Link>
        <p className="mt-8 text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Website information</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-950">Terms of Service</h1>
        <p className="mt-3 text-sm text-slate-500">Effective date: November 28, 2026</p>
        <p className="mt-6 leading-7 text-slate-600">These terms apply to your use of the MedGlow Pharmacy website. By using the site, you agree to these terms. If you do not agree, please discontinue use.</p>
        <div className="mt-8 divide-y divide-slate-100">
          {sections.map((section) => <section key={section.title} className="py-6"><h2 className="text-lg font-semibold text-slate-900">{section.title}</h2><p className="mt-2 leading-7 text-slate-600">{section.body}</p></section>)}
        </div>
        <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm leading-6 text-amber-950">These website terms are general information, not legal advice. Have them reviewed for your business and applicable Nepalese law before relying on them as a final legal agreement.</p>
        <div className="mt-8 flex flex-wrap gap-4 border-t border-slate-100 pt-6 text-sm"><Link href="/privacy-policy" className="font-medium text-emerald-800 underline underline-offset-4">Privacy Policy</Link><a href="mailto:pharmacymedglow@gmail.com" className="font-medium text-emerald-800 underline underline-offset-4">Contact us</a></div>
      </article>
    </main>
  )
}
