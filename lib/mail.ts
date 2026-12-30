import { createTransport } from 'nodemailer'
import { siteConfig } from '@/lib/site-config'

// Emails go out through the shop's own Gmail. See VERCEL_SETUP.md, section 9.
//   GMAIL_APP_PASSWORD  an app password from Google (16 letters), not the normal password. Without it no email is sent.
//   GMAIL_USER          the Gmail address the app password belongs to. Default: the shop email.
//   MAIL_TO             who gets the shop's emails, separated by commas. Default: the shop email.

const user = () => (process.env.GMAIL_USER || siteConfig.email).trim()
// Google shows the app password in four groups. The spaces do not belong to it.
const password = () => (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '')
export const mailLogin = () => ({ user: user(), password: password() })
/** An invisible line in every email of the website, so that lib/mail-clean.ts finds them again and never touches another email. */
export const MAIL_MARK = 'X-MedGlow'
// Only for tests on your own computer: a local address that shows the emails instead of sending them.
const testUrl = () => (process.env.NODE_ENV === 'development' && process.env.MAIL_TEST_URL) || ''

/** `keep`: this email stays in Gmail, also after 30 days. */
export function sendShopMail({ subject, text, html, keep }: { subject: string; text: string; html?: string; keep?: boolean }) {
  return sendMail({ to: (process.env.MAIL_TO || siteConfig.email).split(','), subject, text, html, keep })
}

/** An email to the team goes to the head, and to everybody else as a copy (CC). Without a head it goes to all of them. */
export function toTeam(people: { email: string; level: string }[]) {
  const heads = people.filter(({ level }) => level === 'head').map(({ email }) => email), others = people.filter(({ level }) => level !== 'head').map(({ email }) => email)
  return heads.length ? { to: heads, cc: others } : { to: others }
}

/** For words that people typed: they can never become a link or code in an email. */
export const safeHtml = (words: string) => words.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`)

/** Always plain text. The work schedule and the order emails (lib/mail-design.ts) also have `html`. Everything typed by people goes through safeHtml there. */
export async function sendMail({ to: people, cc: copies = [], subject: title, text, html, keep }: { to: string[]; cc?: string[]; subject: string; text: string; html?: string; keep?: boolean }) {
  const to = people.map((email) => email.trim()).filter(Boolean)
  if (!to.length) return false
  const cc = copies.map((email) => email.trim()).filter((email) => email && !to.includes(email))
  const mail = { from: { name: 'MedGlow Pharmacy', address: user() }, to, cc, subject: title.replace(/\s+/g, ' ').slice(0, 150), text, ...(html ? { html } : {}), ...(keep ? {} : { headers: { [MAIL_MARK]: 'website' } }) }
  try {
    if (testUrl()) {
      const response = await fetch(testUrl(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(mail), signal: AbortSignal.timeout(10_000) })
      return response.ok
    }
    if (!password()) { console.error('Email not sent: GMAIL_APP_PASSWORD is missing'); return false }
    const gmail = createTransport({
      host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: user(), pass: password() },
      connectionTimeout: 8_000, greetingTimeout: 8_000, socketTimeout: 12_000, disableFileAccess: true, disableUrlAccess: true,
    })
    const result = await gmail.sendMail(mail)
    if (result.rejected.length) console.error('Email refused for some people', result.rejected.length)
    return result.accepted.length > 0
  } catch (error) {
    // Only the kind of problem, never the address or the password. EAUTH: the app password is wrong or was removed.
    console.error('Email not sent', (error as { code?: string })?.code || 'unknown error')
    return false
  }
}
