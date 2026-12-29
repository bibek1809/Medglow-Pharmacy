import { after } from 'next/server'
import { sendShopMail } from '@/lib/mail'
import { COMPLAINT, COMPLAINT_DAYS } from '@/lib/form-input'
import { countLimits } from '@/lib/rate-limit'
import { siteConfig } from '@/lib/site-config'
import { createAdminClient } from '@/lib/supabase/server'

const text = (value: unknown, max: number) => (typeof value === 'string' && value.trim().length <= max ? value.trim() : '')

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const name = text(body?.name, 60)
  const phone = text(body?.phone, 25)
  const message = text(body?.message, 2000)
  const interest = text(body?.product_interest, 200) || 'General question'

  // Names in any script, so नेपाली names work too.
  if (!/^[\p{L}\p{M}' .-]{2,60}$/u.test(name)) return Response.json({ error: 'Please enter your name.' }, { status: 400 })
  const digits = phone.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15) return Response.json({ error: 'Please enter a valid phone number.' }, { status: 400 })
  if (message.length < 2) return Response.json({ error: 'Please write your message.' }, { status: 400 })

  const db = createAdminClient()
  const failed = () => Response.json({ error: 'Could not send your message. Please use WhatsApp.' }, { status: 503 })

  // At most three messages an hour from one number. Enough for customers, not for spam.
  const hourAgo = new Date(Date.now() - 60 * 60_000).toISOString()
  const { count, error: countError } = await db.from('inquiries').select('id', { count: 'exact', head: true }).eq('phone', digits).gte('created_at', hourAgo)
  if (countError) { console.error('Inquiry check failed', countError.code, countError.message); return failed() }
  if ((count ?? 0) >= 3) return Response.json({ error: 'You sent a few messages already. For a quick answer, please use WhatsApp.' }, { status: 429 })

  const now = new Date().toISOString()
  const { error } = await db.from('inquiries').insert({ name, email: null, phone: digits, message, product_interest: interest, created_at: now, updated_at: now })
  if (error) { console.error('Inquiry insert failed', error.code, error.message); return failed() }
  const complaint = interest === COMPLAINT
  const lastDay = new Date(Date.now() + COMPLAINT_DAYS * 86_400_000).toLocaleDateString('en-GB', { timeZone: 'Asia/Kathmandu', day: 'numeric', month: 'long', year: 'numeric' })
  // The message is already safe in Admin -> Messages, so the visitor does not wait for the email.
  // The email service allows only so many a day, so a flood of messages stays in Admin.
  if (!countLimits('inquiry-mails', [[20, 60 * 60_000], [60, 24 * 60 * 60_000]])) after(() => sendShopMail({
    // A complaint has to be kept for five years, so the tidy-up of old emails leaves it alone.
    keep: complaint,
    subject: complaint ? `Complaint from ${name}: answer by ${lastDay}` : `New question from ${name}: ${interest}`,
    text: `${message}\n\nName: ${name}\nPhone: ${digits}\nTopic: ${interest}\n\n${complaint ? `The customer must get an answer by ${lastDay}. Please keep this email.` : 'Answer by phone or WhatsApp.'} All messages: ${siteConfig.url}/admin/messages`,
  }))
  return Response.json({ success: true })
}
