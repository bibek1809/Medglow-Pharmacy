import { createHash } from 'node:crypto'

// Backblaze B2: the main place of the photos, and the second copy of the customer files (see lib/photo-store.ts).
// It is used only when these two are set in Vercel:
//   B2_KEY_ID, B2_APPLICATION_KEY
// The key must be limited to one private bucket. A master key, or a key for all buckets, is refused on purpose:
// it could delete everything in the Backblaze account.

type Login = { api: string; download: string; token: string; bucketId: string; bucketName: string; until: number }
let login: Login | null = null
let restsUntil = 0

export function isBackupReady() {
  return Boolean(process.env.B2_KEY_ID && process.env.B2_APPLICATION_KEY)
}

const call = (url: string, init: RequestInit) => fetch(url, { ...init, cache: 'no-store', signal: AbortSignal.timeout(8000) })
const encodePath = (pathname: string) => pathname.split('/').map(encodeURIComponent).join('/')

async function signIn(): Promise<Login> {
  if (login && Date.now() < login.until) return login
  if (Date.now() < restsUntil) throw new Error('Backblaze is resting after an error')
  try {
    const basic = Buffer.from(`${process.env.B2_KEY_ID}:${process.env.B2_APPLICATION_KEY}`).toString('base64')
    const response = await call('https://api.backblazeb2.com/b2api/v4/b2_authorize_account', { headers: { Authorization: `Basic ${basic}` } })
    if (!response.ok) throw new Error(`Backblaze login answered ${response.status}`)
    const data = await response.json()
    const storage = data.apiInfo?.storageApi
    const buckets = storage?.allowed?.buckets
    if (!Array.isArray(buckets) || buckets.length !== 1 || !buckets[0].id || !buckets[0].name) throw new Error('The Backblaze key must be limited to one bucket')
    login = { api: storage.apiUrl, download: storage.downloadUrl, token: data.authorizationToken, bucketId: buckets[0].id, bucketName: buckets[0].name, until: Date.now() + 12 * 60 * 60_000 }
    return login
  } catch (error) {
    restsUntil = Date.now() + 60_000
    throw error
  }
}

/** Sends a request, and signs in again once when the login has ended. */
async function send(request: (account: Login) => Promise<Response>) {
  const response = await request(await signIn())
  if (response.status !== 401) return response
  login = null
  return request(await signIn())
}

const api = (name: string, body: Record<string, unknown>) => send((account) => call(`${account.api}/b2api/v4/${name}`, {
  method: 'POST', headers: { Authorization: account.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ bucketId: account.bucketId, ...body }),
}))

async function answer(response: Response) {
  if (!response.ok) throw new Error(`Backblaze answered ${response.status}`)
  return response.json()
}

/** null when the file does not exist. */
export async function readBackup(pathname: string): Promise<Blob | null> {
  const response = await send((account) => call(`${account.download}/file/${encodeURIComponent(account.bucketName)}/${encodePath(pathname)}`, { headers: { Authorization: account.token } }))
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`Backblaze answered ${response.status}`)
  return response.blob()
}

/** Backblaze keeps every older version of a file. Old chats and addresses must not stay there. */
async function deleteVersions(pathname: string, keepId?: string) {
  const { files } = await answer(await api('b2_list_file_versions', { prefix: pathname, startFileName: pathname, maxFileCount: 100 })) as { files: { fileName: string; fileId: string }[] }
  for (const file of files) {
    if (file.fileName !== pathname || file.fileId === keepId) continue
    await answer(await send((account) => call(`${account.api}/b2api/v4/b2_delete_file_version`, {
      method: 'POST', headers: { Authorization: account.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ fileName: file.fileName, fileId: file.fileId }),
    })))
  }
}

async function upload(pathname: string, content: Uint8Array<ArrayBuffer>, contentType: string) {
  const place = await answer(await api('b2_get_upload_url', {}))
  return answer(await call(place.uploadUrl, {
    method: 'POST',
    headers: { Authorization: place.authorizationToken, 'X-Bz-File-Name': encodePath(pathname), 'Content-Type': contentType, 'X-Bz-Content-Sha1': createHash('sha1').update(content).digest('hex') },
    body: content,
  }))
}

export async function saveBackup(pathname: string, content: Uint8Array<ArrayBuffer>, contentType: string) {
  // Backblaze sometimes refuses one upload address and asks to take a new one.
  const saved = await upload(pathname, content, contentType).catch(() => upload(pathname, content, contentType))
  await deleteVersions(pathname, saved.fileId)
}

export async function listBackup(folder: string) {
  const found: { pathname: string; etag: string; size: number }[] = []
  let startFileName: string | null = null
  do {
    const page: { files: { fileName: string; contentMd5?: string | null; contentSha1?: string; contentLength: number }[]; nextFileName: string | null } = await answer(await api('b2_list_file_names', { prefix: folder, maxFileCount: 1000, ...(startFileName ? { startFileName } : {}) }))
    for (const file of page.files) if (file.contentLength > 0) found.push({ pathname: file.fileName, etag: file.contentMd5 || file.contentSha1 || '', size: file.contentLength })
    startFileName = page.nextFileName
  } while (startFileName)
  return found
}

export const deleteBackup = (pathname: string) => deleteVersions(pathname)
