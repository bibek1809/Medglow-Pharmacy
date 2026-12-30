import LegalPage from '@/components/LegalPage'
import { pageMetadata } from '@/lib/seo'

export const metadata = pageMetadata({ title: 'Terms of service', description: 'Review the terms for using the MedGlow Pharmacy website and contacting our team.', path: '/terms' })

const sections = [
  { title: 'Who we are', body: 'This website belongs to MedGlow Pharmacy, Harsha Chowk, Dadhikot, Suryabinayak-4, Bhaktapur, Nepal. VAT number 127168153.' },
  { title: 'Using this website', body: 'You agree to use this website lawfully and respectfully. Do not attempt to disrupt the site, access systems or data without permission, or submit information that is false, harmful, or unlawful.' },
  { title: 'Information is not a diagnosis', body: 'Website content and chat responses are for general information only. They are not a substitute for examination, diagnosis, treatment, or individualized advice from a licensed healthcare professional. Always read product labels and ask a pharmacist or clinician if you are unsure whether a product is appropriate for you.' },
  { title: 'Products, orders, and inquiries', body: 'Product information, prices, and availability may change without notice. An order request or inquiry sent from this website does not guarantee that an item is in stock. Our team confirms every order, its final price, delivery charge, and payment with you by phone or on WhatsApp. You can cancel an order in your account until our team accepts it. Only skin care, hair care and baby care products are sold online.' },
  { title: 'Damaged products and returns', body: 'We do not take back products and do not give refunds because of a change of mind. If a product arrives damaged, we change it. Contact us on WhatsApp or call +977 9763259854 with your order number or the order details from your account, and show us a photo of the damage. Your rights under the law of Nepal stay as they are.' },
  { title: 'Complaints', body: 'If you are not happy with a product, a delivery or our service, tell MedGlow Pharmacy, Harsha Chowk, Dadhikot, Suryabinayak-4, Bhaktapur. Call or write on WhatsApp to +977 9763259854, send an email to pharmacymedglow@gmail.com, or choose "Complaint" in the form on our contact page. We look into every complaint and answer it within 15 days.' },
  { title: 'Delivery', body: 'Our delivery partner Nepal Can Move brings orders to your door in the places it covers. If your place is not covered, we call you to find another way or cancel the order. You see the delivery charge when you choose your place. Where no charge is shown, we tell you by phone before we send anything. If you ask them to hold the parcel, a hold charge of Rs. 50 for every 7 days is added. Nepal Can Move is a separate company and can change its charges.' },
  { title: 'External services and links', body: 'This site may link to third-party websites or messaging platforms. Those services are operated independently, and their own terms and privacy policies apply when you use them.' },
  { title: 'Website content and availability', body: 'We aim to keep information useful and current, but make no guarantee that all content is complete, error-free, or continuously available. To the extent permitted by applicable law, MedGlow Pharmacy is not responsible for indirect loss arising from reliance on general website information or temporary service interruptions.' },
  { title: 'Updates and contact', body: 'We may update these terms as our services or legal requirements change. Continued use of the website after an update means you accept the revised terms. Questions can be sent to pharmacymedglow@gmail.com or +977 9763259854.' },
]

export default function TermsPage() {
  return <LegalPage title="Terms of service" updated="December 30, 2026" intro="These terms apply to your use of the MedGlow Pharmacy website. By using the site, you agree to these terms. If you do not agree, please discontinue use." sections={sections} note="For urgent health concerns, contact a doctor or the local emergency service. Do not rely on this website." other={{ name: 'Privacy policy', path: '/privacy-policy' }} />
}
