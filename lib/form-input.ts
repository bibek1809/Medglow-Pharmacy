/** Cleans text from a form: one line, trimmed, and never longer than allowed. */
export function text(value: unknown, max: number) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

/** A Nepali mobile number with the country code, or null. */
export function normalizePhone(value: unknown) {
  const digits = String(value ?? '').replace(/\D/g, '')
  if (/^9[78]\d{8}$/.test(digits)) return `977${digits}`
  if (/^9779[78]\d{8}$/.test(digits)) return digits
  return null
}
