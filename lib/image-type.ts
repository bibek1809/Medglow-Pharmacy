/** Checks the first bytes, because a file name or type can lie. */
export function imageType(file: ArrayBuffer) {
  const bytes = new Uint8Array(file.slice(0, 12))
  const has = (start: number, ...values: number[]) => values.every((value, index) => bytes[start + index] === value)
  if (has(0, 0xff, 0xd8, 0xff)) return { type: 'image/jpeg', extension: 'jpg' }
  if (has(0, 0x89, 0x50, 0x4e, 0x47)) return { type: 'image/png', extension: 'png' }
  if (has(0, 0x52, 0x49, 0x46, 0x46) && has(8, 0x57, 0x45, 0x42, 0x50)) return { type: 'image/webp', extension: 'webp' }
  return null
}
