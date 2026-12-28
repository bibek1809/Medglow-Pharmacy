import { siteConfig } from '@/lib/site-config'

// Emails go through Resend (resend.com). See VERCEL_SETUP.md, section 9.
//   RESEND_API_KEY  the key from Resend. Without it no email is sent.
//   MAIL_TO         who gets the shop's emails, separated by commas. Default: the shop email.
//   MAIL_FROM       the sender. The default works only for the email address that owns the Resend account,
//                   until medglowpharmacy.com.np is verified in Resend. Emails to employees need that too.

export function isMailConfigured() {
  return Boolean(process.env.RESEND_API_KEY)
}

// Only for tests on your own computer: a local address that shows the emails instead of sending them.
const MAIL_API = (process.env.NODE_ENV === 'development' && process.env.MAIL_TEST_URL) || 'https://api.resend.com/emails'

export function sendShopMail({ subject, text }: { subject: string; text: string }) {
  return sendMail({ to: (process.env.MAIL_TO || siteConfig.email).split(','), subject, text })
}

/** Plain text only, so nothing a visitor types can become a link or code in the email. */
export async function sendMail({ to: people, cc: copies = [], subject, text }: { to: string[]; cc?: string[]; subject: string; text: string }) {
  if (!isMailConfigured()) { console.error('Email not sent: RESEND_API_KEY is missing'); return false }
  const to = people.map((email) => email.trim()).filter(Boolean)
  if (!to.length) return false
  const cc = copies.map((email) => email.trim()).filter((email) => email && !to.includes(email))
  try {
    const response = await fetch(MAIL_API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'MedGlow website <onboarding@resend.dev>', to, ...(cc.length ? { cc } : {}), subject: subject.replace(/\s+/g, ' ').slice(0, 150), text }),
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return true
    const problem = await response.json().catch(() => null)
    console.error('Email not sent', response.status, problem?.name || '')
  } catch (error) {
    console.error('Email not sent', error instanceof Error ? error.message : 'unknown error')
  }
  return false
}
