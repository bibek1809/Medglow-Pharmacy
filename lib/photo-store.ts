import { createHash, randomUUID } from 'node:crypto'
import { deleteBackup, isBackupReady, listBackup, readBackup, saveBackup } from '@/lib/backup-store'
import { createAdminClient } from '@/lib/supabase/server'

// Where the shop files are kept. Both places are private: only the server can open them.
//   products/  catalog/  logos/   photos, shown by app/product-photo: Backblaze (lib/backup-store.ts)
//   customers/<id>/               the last chat and delivery details of a signed-in customer: Supabase, copy at Backblaze
//   settings/                     the festival dates: Supabase, copy at Backblaze
// Without a Backblaze key everything is kept in Supabase.
// Until 27 December 2026 the files were in Vercel Blob, which stops for up to
// 30 days when its small monthly number of uploads is used up.

const FOLDER = 'shop-files'
export type StoredFile = { pathname: string; etag: string; size: number }

const files = () => createAdminClient().storage.from(FOLDER)
const isInBackblaze = (pathname: string) => isBackupReady() && /^(products|catalog|logos)\//.test(pathname)
const isMissing = (error: { message?: string }) => /not found/i.test(error.message || '')

export function isStoreReady() {
  return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
}

/** null when the file does not exist. */
export async function readFile(pathname: string): Promise<Blob | null> {
  if (isInBackblaze(pathname)) {
    try {
      const photo = await readBackup(pathname)
      if (photo) return photo
    } catch (error) { console.error('Backblaze does not answer', error instanceof Error ? error.message : 'unknown error') }
    // Photos from the first days can still be in Supabase.
    return readMain(pathname)
  }
  try { return await readMain(pathname) } catch (error) {
    if (!isBackupReady()) throw error
    console.error('Supabase storage does not answer, using Backblaze', error instanceof Error ? error.message : 'unknown error')
    return readBackup(pathname)
  }
}

async function readMain(pathname: string): Promise<Blob | null> {
  // Supabase keeps copies of a file for a while and would still give the old one right after a change. A new address each time gets the real file.
  const { data, error } = await files().download(pathname, { cacheNonce: randomUUID() })
  if (!error) return data
  if (isMissing(error)) return null
  // A missing file is sometimes reported without words: look in the folder before calling it a problem.
  const cut = pathname.lastIndexOf('/')
  const { data: found, error: listError } = await files().list(pathname.slice(0, cut), { limit: 100, search: pathname.slice(cut + 1) })
  if (!listError && !found?.some((file) => file.name === pathname.slice(cut + 1))) return null
  throw new Error(error.message || 'The file could not be read')
}

/** Saves a file and returns its version. The Supabase folder is made the first time. */
export async function saveFile(pathname: string, body: ArrayBuffer | string, contentType: string, overwrite = true) {
  const content = typeof body === 'string' ? new TextEncoder().encode(body) : new Uint8Array(body)
  if (isInBackblaze(pathname)) {
    await saveBackup(pathname, content, contentType)
    // An older copy of this photo in Supabase must not come back later.
    await files().remove([pathname]).catch(() => undefined)
    return createHash('md5').update(content).digest('hex')
  }
  const save = () => files().upload(pathname, content, { contentType, upsert: overwrite, cacheControl: '0' })
  let { error } = await save()
  if (error && /bucket not found/i.test(error.message)) {
    const made = await createAdminClient().storage.createBucket(FOLDER, { public: false })
    if (made.error && !/already exists/i.test(made.error.message)) throw new Error(made.error.message)
    error = (await save()).error
  }
  if (error) throw new Error(error.message)
  // The file is safe already: a problem with the second copy must not stop the customer or the admin.
  if (isBackupReady()) await saveBackup(pathname, content, contentType).catch((problem) => console.error('No second copy at Backblaze', problem instanceof Error ? problem.message : 'unknown error'))
  return createHash('md5').update(content).digest('hex')
}

export async function deleteFile(pathname: string) {
  const { error } = await files().remove([pathname])
  if (error && !isMissing(error)) throw new Error(error.message)
  // A customer who clears the chat must be sure that it is gone everywhere.
  if (isBackupReady()) await deleteBackup(pathname)
}

export async function listFiles(folder: string): Promise<StoredFile[]> {
  if (!isInBackblaze(folder)) return listMain(folder)
  const [photos, older] = await Promise.all([listBackup(folder), listMain(folder).catch(() => [])])
  return [...new Map([...older, ...photos].map((file) => [file.pathname, file])).values()]
}

async function listMain(folder: string): Promise<StoredFile[]> {
  const found: StoredFile[] = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await files().list(folder.replace(/\/$/, ''), { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } })
    if (error) { if (isMissing(error)) return found; throw new Error(error.message) }
    for (const file of data || []) if (file.id) found.push({ pathname: `${folder}${file.name}`, etag: String(file.metadata?.eTag || file.updated_at || ''), size: Number(file.metadata?.size) || 0 })
    if (!data || data.length < 1000) return found
  }
}
