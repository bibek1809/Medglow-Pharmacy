import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Privacy Policy | MedGlow Pharmacy',
  description: 'Learn how MedGlow Pharmacy handles personal information when you contact us or use our website.',
  alternates: { canonical: 'https://medglowpharmacy.com.np/privacy-policy' },
}

const sections = [
  { title: 'Information you choose to share', body: 'When you submit an inquiry or contact us, we may receive details such as your name, email address, phone number, message, and the products or services you ask about. Please do not send sensitive medical records or payment-card information through a general website inquiry.' },
  { title: 'How we use information', body: 'We use inquiry details to respond to your questions, provide requested pharmacy and product information, coordinate customer support, and maintain the security and operation of our website. We do not use this website to diagnose conditions or replace advice from a qualified health professional.' },
  { title: 'Sharing and service providers', body: 'We do not sell personal information. Information may be processed by service providers that support our website, hosting, communications, or security, and may be disclosed when required by applicable law or to protect the rights and safety of our customers and business.' },
  { title: 'Cookies and technical information', body: 'Our hosting and analytics services may process technical information such as device, browser, and general usage data to operate and improve the site. Your browser settings can help control cookies and similar technologies.' },
  { title: 'Retention and security', body: 'We keep information only as long as reasonably needed for the purposes described above, to meet legal obligations, or to resolve disputes. We use reasonable safeguards, but no internet transmission or storage system can be guaranteed completely secure.' },
  { title: 'Your choices and contact', body: 'You may contact us to ask about, correct, or request deletion of information you provided, subject to applicable legal requirements. Contact MedGlow Pharmacy at pharmacymedglow@gmail.com or +977 9763259854.' },
]

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-800 sm:px-6 sm:py-16">
      <article className="mx-auto max-w-3xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <Link href="/" className="text-sm font-semibold text-emerald-800 hover:text-emerald-700">← MedGlow Pharmacy</Link>
        <p className="mt-8 text-xs font-bold uppercase tracking-[0.2em] text-emerald-700">Your information</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-950">Privacy Policy</h1>
        <p className="mt-3 text-sm text-slate-500">Effective date: November 28, 2026</p>
        <p className="mt-6 leading-7 text-slate-600">MedGlow Pharmacy respects your privacy. This policy explains what information may be collected through our website and how it is used when you contact us or request assistance.</p>
        <div className="mt-8 divide-y divide-slate-100">
          {sections.map((section) => <section key={section.title} className="py-6"><h2 className="text-lg font-semibold text-slate-900">{section.title}</h2><p className="mt-2 leading-7 text-slate-600">{section.body}</p></section>)}
        </div>
        <p className="mt-4 rounded-2xl bg-emerald-50 p-4 text-sm leading-6 text-emerald-950">For urgent health concerns, contact a qualified healthcare professional or local emergency service rather than relying on this website.</p>
        <div className="mt-8 flex flex-wrap gap-4 border-t border-slate-100 pt-6 text-sm"><Link href="/terms" className="font-medium text-emerald-800 underline underline-offset-4">Terms of Service</Link><a href="mailto:pharmacymedglow@gmail.com" className="font-medium text-emerald-800 underline underline-offset-4">Contact us</a></div>
      </article>
    </main>
  )
}
