/** Cleans text from a form: one line, trimmed, and never longer than allowed. */
export function text(value: unknown, max: number) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

/** Nepali digits, as some phone keyboards type them, become ordinary ones. */
const latinDigits = (value: string) => value.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966))

/** A Nepali mobile number with the country code, or null. */
export function normalizePhone(value: unknown) {
  const digits = latinDigits(String(value ?? '')).replace(/\D/g, '')
  if (/^9[78]\d{8}$/.test(digits)) return `977${digits}`
  if (/^9779[78]\d{8}$/.test(digits)) return digits
  return null
}

/** A picture on this website, or a safe address on another one. */
export function isPictureUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 2000) return false
  if (value.startsWith('/')) return !value.startsWith('//') && !value.includes('..')
  try { return new URL(value).protocol === 'https:' } catch { return false }
}

/** Finds the same person again: small letters, without spaces, dots and other signs. */
export const personKey = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '')

/** The topic of the contact form for a complaint. The law of Nepal gives the shop 15 days to answer one. */
export const COMPLAINT = 'Complaint'
export const COMPLAINT_DAYS = 15
