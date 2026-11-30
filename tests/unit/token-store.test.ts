import { describe, expect, it } from 'vitest'
import { clearToken, loadToken, saveToken, TOKEN_KEY, type KeyValueStore } from '@/core/auth/storage'
import { fetchDisplayName, UnauthorizedError } from '@/core/auth/account'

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
    if (this.broken) throw new Error('blocked')
    this.items.delete(key)
  }
}

describe('token storage', () => {
  it('saves, loads and clears the token', () => {
    const storage = new MemoryStorage()
    expect(saveToken(storage, 'abc')).toBe(true)
    expect(storage.items.get(TOKEN_KEY)).toBe('abc')
    expect(loadToken(storage)).toBe('abc')
    clearToken(storage)
    expect(loadToken(storage)).toBeNull()
  })

  it('treats an empty stored value as no token', () => {
    const storage = new MemoryStorage()
    storage.setItem(TOKEN_KEY, '')
    expect(loadToken(storage)).toBeNull()
  })

  it('does not throw when storage is blocked', () => {
    const storage = new MemoryStorage(true)
    expect(loadToken(storage)).toBeNull()
    expect(saveToken(storage, 'abc')).toBe(false)
    expect(() => clearToken(storage)).not.toThrow()
  })
})

describe('fetchDisplayName', () => {
  const okResponse = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  it('reads the display name with the bearer token', async () => {
    let auth: string | null = null
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      expect(url).toBe('https://api.example.test/api/0.6/user/details.json')
      auth = new Headers(init?.headers).get('Authorization')
      return okResponse({ user: { display_name: 'Rodrigo' } })
    }) as typeof fetch
    await expect(fetchDisplayName('https://api.example.test', 'tok', fetchImpl)).resolves.toBe('Rodrigo')
    expect(auth).toBe('Bearer tok')
  })

  it('reports a refused token as UnauthorizedError', async () => {
    const fetchImpl = (async () => okResponse({}, 401)) as typeof fetch
    await expect(fetchDisplayName('https://api.example.test', 'tok', fetchImpl)).rejects.toBeInstanceOf(UnauthorizedError)
  })

  it('reports other HTTP failures and unexpected bodies', async () => {
    const serverError = (async () => okResponse({}, 503)) as typeof fetch
    const noName = (async () => okResponse({ user: {} })) as typeof fetch
    const notJson = (async () => new Response('x', { status: 200 })) as typeof fetch
    await expect(fetchDisplayName('https://api.example.test', 'tok', serverError)).rejects.toThrow('HTTP 503')
    await expect(fetchDisplayName('https://api.example.test', 'tok', noName)).rejects.toThrow('display name')
    await expect(fetchDisplayName('https://api.example.test', 'tok', notJson)).rejects.toThrow('display name')
  })
})
