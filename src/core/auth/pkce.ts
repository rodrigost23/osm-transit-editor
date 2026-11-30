// PKCE helpers (RFC 7636) and random state for the OpenStreetMap OAuth 2.0 login.

const UNRESERVED = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'

export type Filler = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>
export type Digest = (data: Uint8Array<ArrayBuffer>) => Promise<ArrayBuffer>

const cryptoFill: Filler = (bytes) => crypto.getRandomValues(bytes)
const sha256: Digest = (data) => crypto.subtle.digest('SHA-256', data)

/** A random string of unreserved characters, as PKCE verifiers and OAuth state require. */
export function randomString(length: number, fill: Filler = cryptoFill): string {
  // Bytes at or above this limit would make some characters more likely than others, so they are skipped.
  const limit = 256 - (256 % UNRESERVED.length)
  let out = ''
  while (out.length < length) {
    for (const byte of fill(new Uint8Array(length))) {
      if (byte < limit && out.length < length) out += UNRESERVED[byte % UNRESERVED.length]
    }
  }
  return out
}

/** Base64url without padding, the encoding PKCE uses. */
export function base64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** The S256 code challenge for a verifier. */
export async function codeChallenge(verifier: string, digest: Digest = sha256): Promise<string> {
  return base64url(new Uint8Array(await digest(new TextEncoder().encode(verifier))))
}
