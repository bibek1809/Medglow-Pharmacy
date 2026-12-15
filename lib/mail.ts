import { siteConfig } from '@/lib/site-config'

// Emails to the shop go through Resend (resend.com). See VERCEL_SETUP.md, section 9.
//   RESEND_API_KEY  the key from Resend. Without it no email is sent.
//   MAIL_TO         who gets the emails, separated by commas. Default: the shop email.
//   MAIL_FROM       the sender. The default works only for the email address that owns the Resend account,
//                   until medglowpharmacy.com.np is verified in Resend.

export function isMailConfigured() {
  return Boolean(process.env.RESEND_API_KEY)
}

/** Plain text only, so nothing a visitor types can become a link or code in the email. */
export async function sendShopMail({ subject, text }: { subject: string; text: string }) {
  if (!isMailConfigured()) { console.error('Email not sent: RESEND_API_KEY is missing'); return false }
  const to = (process.env.MAIL_TO || siteConfig.email).split(',').map((email) => email.trim()).filter(Boolean)
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: process.env.MAIL_FROM || 'MedGlow website <onboarding@resend.dev>', to, subject: subject.replace(/\s+/g, ' ').slice(0, 150), text }),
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
