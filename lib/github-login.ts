// GitHub signs a short pass for each run of a workflow (OpenID Connect). It works for a few minutes only,
// so no key has to be kept on GitHub. Only the photo workflow, on the branch below, is let in.

export const PHOTO_PASS_AUDIENCE = 'https://medglowpharmacy.com.np'
const ISSUER = 'https://token.actions.githubusercontent.com'
// The number of github.com/bibek1809/Medglow-Pharmacy. A number cannot be taken over by somebody else, a name can.
const REPOSITORY_ID = '1271810835'
const BRANCH = 'refs/heads/v0/medglow-official'
const WORKFLOW = `/.github/workflows/new-photos.yml@${BRANCH}`

type Key = JsonWebKey & { kid?: string }
let keys: { at: number; list: Key[] } = { at: 0, list: [] }

async function findKey(kid: string) {
  const known = () => keys.list.find((key) => key.kid === kid)
  const age = Date.now() - keys.at
  // Fresh keys at most once a minute, so that false passes cannot make the website ask GitHub all the time.
  if (age < 60_000 || (known() && age < 3_600_000)) return known()
  const response = await fetch(`${ISSUER}/.well-known/jwks`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error(`GitHub keys: ${response.status}`)
  keys = { at: Date.now(), list: (await response.json()).keys || [] }
  return known()
}

const bytes = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0))
const json = (part: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(bytes(part))) || {}

/** True only for a real, fresh pass of our own photo workflow. */
export async function isPhotoWorkflow(request: Request) {
  const pass = /^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(request.headers.get('authorization') || '')
  if (!pass) return false
  let head: Record<string, unknown>, claims: Record<string, unknown>, signature: Uint8Array<ArrayBuffer>
  try { head = json(pass[1]); claims = json(pass[2]); signature = bytes(pass[3]) } catch { return false }
  const now = Date.now() / 1000
  const fits = head.alg === 'RS256' && typeof head.kid === 'string'
    && claims.iss === ISSUER && claims.aud === PHOTO_PASS_AUDIENCE
    && claims.repository_id === REPOSITORY_ID && claims.ref === BRANCH && claims.event_name === 'push'
    && String(claims.workflow_ref).endsWith(WORKFLOW)
    && Number(claims.exp) > now && Number(claims.nbf) < now + 60
  if (!fits) return false
  const key = await findKey(head.kid as string)
  if (!key) return false
  const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
  const imported = await crypto.subtle.importKey('jwk', { kty: key.kty, n: key.n, e: key.e }, rsa, false, ['verify'])
  return crypto.subtle.verify(rsa, imported, signature, new TextEncoder().encode(`${pass[1]}.${pass[2]}`))
}
