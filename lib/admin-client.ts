/** The website asked us to slow down. */
class TooFast extends Error {}

/** Calls an admin API from the browser and turns every problem into a readable message. */
export async function adminFetch<T = Record<string, unknown>>(url: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const isForm = options.body instanceof FormData
  const response = await fetch(url, {
    method: options.method || 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    ...(options.body === undefined ? {} : { body: isForm ? (options.body as FormData) : JSON.stringify(options.body) }),
    ...(options.body === undefined || isForm ? {} : { headers: { 'Content-Type': 'application/json' } }),
  })
  const data = await response.json().catch(() => ({}))
  if (response.status === 401 || response.status === 403) throw new Error('Your login has ended. Reload this page and log in again.')
  if (response.status === 429) throw new TooFast(data.error || 'That was very fast. Please wait a minute and try again.')
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.')
  return data as T
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}

/** A phone number as a WhatsApp chat link. Ten-digit Nepali numbers get the country code. */
export function whatsAppLink(phone: string) {
  const digits = phone.replace(/\D/g, '')
  return `https://wa.me/${digits.length === 10 ? `977${digits}` : digits}`
}

/** Excel runs cells that start with = + - @ as formulas, so customer text gets a quote in front. */
export function csvCell(value: unknown) {
  const text = String(value ?? '')
  return `"${(/^[=+\-@\t\r]/.test(text) && !/^[+-]?\d+$/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`
}

export function downloadCsv(name: string, lines: string[]) {
  const url = URL.createObjectURL(new Blob([`\ufeff${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url; link.download = name; link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Phone photos are often too big to upload: shrink them to 1200 px in the browser first. A small photo is sent as it is. */
async function shrinkPhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap
  try { bitmap = await createImageBitmap(file) } catch { throw new Error(`${file.name}: this photo type cannot be read here. Use JPG, PNG or WebP.`) }
  if (file.type === 'image/jpeg' && file.size < 400_000 && Math.max(bitmap.width, bitmap.height) <= 1200) { bitmap.close(); return file }
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not prepare the photo.')
  context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close()
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not prepare the photo.')), 'image/jpeg', 0.85))
}

/** Saves a photo in the shop's storage and returns the address to use on the website. */
export async function sendPhoto(file: File, slug?: string): Promise<string> {
  const body = new FormData()
  body.set('file', new File([await shrinkPhoto(file)], `${file.name.replace(/\.[^.]*$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' }))
  if (slug) body.set('slug', slug)
  // Many photos in a row can reach the limit of the website: wait a little and go on.
  for (let attempt = 0; ; attempt += 1) {
    try { return (await adminFetch<{ url: string }>('/api/admin/product-image', { method: 'POST', body })).url } catch (problem) {
      if (!(problem instanceof TooFast) || attempt >= 4) throw problem
      await new Promise((resolve) => window.setTimeout(resolve, 20_000))
    }
  }
}
