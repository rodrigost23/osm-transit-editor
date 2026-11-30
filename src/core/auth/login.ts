// The OpenStreetMap OAuth 2.0 login: authorization code flow with PKCE, for a public client (no secret).
import { codeChallenge, randomString, type Digest, type Filler } from './pkce'
import { PENDING_KEY, type KeyValueStore } from './storage'

export class LoginError extends Error {}

export interface LoginSettings {
  /** The OpenStreetMap website, which serves the authorization and token endpoints. */
  webUrl: string
  clientId: string
  redirectUri: string
  /** Space-separated scopes, for example "read_prefs write_api". */
  scope: string
}

/** What the login needs back from the redirect, kept in session storage until then. */
export interface PendingLogin {
  state: string
  verifier: string
}

/** The callback page's address, from the app's origin and base path. */
export function callbackUrl(origin: string, baseUrl: string): string {
  return new URL(`${baseUrl}oauth-callback.html`, origin).href
}

/** The URL the browser is sent to. The code challenge is computed from the verifier kept for the redirect. */
export function authorizeUrl(settings: LoginSettings, state: string, challenge: string): string {
  const url = new URL('/oauth2/authorize', settings.webUrl)
  url.search = new URLSearchParams({
    client_id: settings.clientId,
    redirect_uri: settings.redirectUri,
    response_type: 'code',
    scope: settings.scope,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString()
  return url.href
}

/** Creates a verifier and state, keeps them for the redirect, and returns the URL to send the browser to. */
export async function startLogin(
  settings: LoginSettings,
  pending: KeyValueStore,
  fill?: Filler,
  digest?: Digest,
): Promise<string> {
  const verifier = randomString(64, fill)
  const state = randomString(32, fill)
  const challenge = await codeChallenge(verifier, digest)
  const saved: PendingLogin = { state, verifier }
  try {
    pending.setItem(PENDING_KEY, JSON.stringify(saved))
  } catch {
    throw new LoginError('This browser does not allow saving the login state, so the login cannot start.')
  }
  return authorizeUrl(settings, state, challenge)
}

/**
 * Checks the redirect and exchanges the code for an access token. The pending state is used once and
 * removed whether or not the login succeeds. Errors carry messages that are safe to show.
 */
export async function finishLogin(
  params: URLSearchParams,
  pending: KeyValueStore,
  settings: LoginSettings,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const saved = takePending(pending)
  const denied = params.get('error')
  if (denied) throw new LoginError(`OpenStreetMap did not authorize the app (${denied}). Start the login again to retry.`)
  if (!saved) throw new LoginError('This login was not started in this browser tab, or it has expired. Start it again from the editor.')
  if (params.get('state') !== saved.state) throw new LoginError('The login response did not match the one started here. Start it again.')
  const code = params.get('code')
  if (!code) throw new LoginError('OpenStreetMap did not return an authorization code. Start the login again.')

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: settings.redirectUri,
    client_id: settings.clientId,
    code_verifier: saved.verifier,
  })
  const response = await fetchImpl(new URL('/oauth2/token', settings.webUrl).href, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body,
  })
  if (!response.ok) throw new LoginError(`OpenStreetMap refused the token request (HTTP ${response.status}).`)
  const json = (await response.json().catch(() => null)) as { access_token?: unknown } | null
  if (typeof json?.access_token !== 'string' || json.access_token === '') {
    throw new LoginError('OpenStreetMap returned no access token.')
  }
  return json.access_token
}

/** Reads and removes the pending login. Returns null when there is none or it is malformed. */
export function takePending(pending: KeyValueStore): PendingLogin | null {
  let raw: string | null = null
  try {
    raw = pending.getItem(PENDING_KEY)
    pending.removeItem(PENDING_KEY)
  } catch {
    return null
  }
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<PendingLogin>
    if (typeof value.state === 'string' && typeof value.verifier === 'string') {
      return { state: value.state, verifier: value.verifier }
    }
  } catch {
    // Fall through: a value that is not JSON is treated as no pending login.
  }
  return null
}
