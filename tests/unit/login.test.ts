import { describe, expect, it } from 'vitest'
import {
  authorizeUrl,
  callbackUrl,
  finishLogin,
  LoginError,
  startLogin,
  takePending,
  type LoginSettings,
} from '@/core/auth/login'
import { PENDING_KEY, type KeyValueStore } from '@/core/auth/storage'

class MemoryStorage implements KeyValueStore {
  readonly items = new Map<string, string>()
  private readonly broken: boolean
  constructor(broken = false) {
    this.broken = broken
  }
  getItem(key: string) {
    if (this.broken) throw new Error('blocked')
    return this.items.get(key) ?? null
  }
  setItem(key: string, value: string) {
    if (this.broken) throw new Error('blocked')
    this.items.set(key, value)
  }
  removeItem(key: string) {
    this.items.delete(key)
  }
}

const settings: LoginSettings = {
  webUrl: 'https://www.openstreetmap.org',
  clientId: 'client-123',
  redirectUri: 'https://example.test/app/oauth-callback.html',
  scope: 'read_prefs write_api',
}

// Fills bytes with a fixed value, so verifier and state are predictable.
const fixedFill = (bytes: Uint8Array<ArrayBuffer>) => bytes.fill(0)

function tokenResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('callbackUrl', () => {
  it('joins the origin and base path into the callback page', () => {
    expect(callbackUrl('https://rodrigost23.github.io', '/osm-transit-editor/')).toBe(
      'https://rodrigost23.github.io/osm-transit-editor/oauth-callback.html',
    )
    expect(callbackUrl('http://localhost:5173', '/')).toBe('http://localhost:5173/oauth-callback.html')
  })
})

describe('authorizeUrl', () => {
  it('builds the PKCE authorization request', () => {
    const url = new URL(authorizeUrl(settings, 'state-1', 'challenge-1'))
    expect(url.origin + url.pathname).toBe('https://www.openstreetmap.org/oauth2/authorize')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: 'client-123',
      redirect_uri: settings.redirectUri,
      response_type: 'code',
      scope: 'read_prefs write_api',
      state: 'state-1',
      code_challenge: 'challenge-1',
      code_challenge_method: 'S256',
    })
  })
})

describe('startLogin', () => {
  it('keeps the verifier and state, and returns the authorization URL', async () => {
    const pending = new MemoryStorage()
    const url = new URL(await startLogin(settings, pending, fixedFill))
    const saved = JSON.parse(pending.items.get(PENDING_KEY) ?? '{}') as { state: string; verifier: string }
    expect(saved.state).toBe('A'.repeat(32))
    expect(saved.verifier).toBe('A'.repeat(64))
    expect(url.searchParams.get('state')).toBe(saved.state)
    expect(url.searchParams.get('code_challenge')).toMatch(/^[A-Za-z0-9\-_]{43}$/)
  })

  it('fails when the state cannot be saved', async () => {
    await expect(startLogin(settings, new MemoryStorage(true), fixedFill)).rejects.toThrow(LoginError)
  })
})

describe('takePending', () => {
  it('returns the saved login once and removes it', () => {
    const storage = new MemoryStorage()
    storage.setItem(PENDING_KEY, JSON.stringify({ state: 's', verifier: 'v' }))
    expect(takePending(storage)).toEqual({ state: 's', verifier: 'v' })
    expect(takePending(storage)).toBeNull()
  })

  it('treats malformed or missing values as no login', () => {
    const storage = new MemoryStorage()
    expect(takePending(storage)).toBeNull()
    storage.setItem(PENDING_KEY, 'not json')
    expect(takePending(storage)).toBeNull()
    storage.setItem(PENDING_KEY, JSON.stringify({ state: 1 }))
    expect(takePending(storage)).toBeNull()
  })

  it('returns null when storage is blocked', () => {
    expect(takePending(new MemoryStorage(true))).toBeNull()
  })
})

describe('finishLogin', () => {
  const withPending = () => {
    const storage = new MemoryStorage()
    storage.setItem(PENDING_KEY, JSON.stringify({ state: 'expected', verifier: 'the-verifier' }))
    return storage
  }

  it('exchanges the code for a token with the verifier', async () => {
    let sent: { url: string; init?: RequestInit } | undefined
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      sent = { url, init }
      return tokenResponse({ access_token: 'token-abc' })
    }) as typeof fetch
    const token = await finishLogin(new URLSearchParams({ code: 'the-code', state: 'expected' }), withPending(), settings, fetchImpl)

    expect(token).toBe('token-abc')
    expect(sent?.url).toBe('https://www.openstreetmap.org/oauth2/token')
    expect(sent?.init?.method).toBe('POST')
    const body = new URLSearchParams(sent?.init?.body as URLSearchParams)
    expect(Object.fromEntries(body)).toEqual({
      grant_type: 'authorization_code',
      code: 'the-code',
      redirect_uri: settings.redirectUri,
      client_id: 'client-123',
      code_verifier: 'the-verifier',
    })
  })

  it('reports a denial from OpenStreetMap', async () => {
    await expect(
      finishLogin(new URLSearchParams({ error: 'access_denied', state: 'expected' }), withPending(), settings),
    ).rejects.toThrow(/access_denied/)
  })

  it('rejects a redirect without a pending login', async () => {
    await expect(
      finishLogin(new URLSearchParams({ code: 'c', state: 'expected' }), new MemoryStorage(), settings),
    ).rejects.toThrow(/not started/)
  })

  it('rejects a state that does not match, and uses the pending login only once', async () => {
    const storage = withPending()
    await expect(finishLogin(new URLSearchParams({ code: 'c', state: 'other' }), storage, settings)).rejects.toThrow(/did not match/)
    expect(storage.items.has(PENDING_KEY)).toBe(false)
  })

  it('rejects a redirect without a code', async () => {
    await expect(finishLogin(new URLSearchParams({ state: 'expected' }), withPending(), settings)).rejects.toThrow(/authorization code/)
  })

  it('reports a refused token request without its body', async () => {
    const fetchImpl = (async () => tokenResponse({ error: 'invalid_grant' }, 400)) as typeof fetch
    await expect(
      finishLogin(new URLSearchParams({ code: 'c', state: 'expected' }), withPending(), settings, fetchImpl),
    ).rejects.toThrow('HTTP 400')
  })

  it('rejects a response without an access token', async () => {
    const empty = (async () => tokenResponse({ token_type: 'Bearer' })) as typeof fetch
    const notJson = (async () => new Response('oops', { status: 200 })) as typeof fetch
    await expect(finishLogin(new URLSearchParams({ code: 'c', state: 'expected' }), withPending(), settings, empty)).rejects.toThrow(
      /no access token/,
    )
    await expect(finishLogin(new URLSearchParams({ code: 'c', state: 'expected' }), withPending(), settings, notJson)).rejects.toThrow(
      /no access token/,
    )
  })
})
