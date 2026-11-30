import { describe, expect, it } from 'vitest'
import { base64url, codeChallenge, randomString } from '@/core/auth/pkce'

const UNRESERVED = /^[A-Za-z0-9\-._~]*$/

describe('randomString', () => {
  it('returns the requested length of unreserved characters', () => {
    const value = randomString(64)
    expect(value).toHaveLength(64)
    expect(value).toMatch(UNRESERVED)
  })

  it('skips bytes above the unbiased limit and keeps asking for more', () => {
    // 250 is above the limit (198), so only the bytes below it are used.
    const batches = [new Uint8Array([250, 250, 0, 1]), new Uint8Array([2, 3, 250])]
    let call = 0
    const value = randomString(4, () => batches[call++] ?? new Uint8Array([0, 0, 0, 0]))
    expect(value).toBe('ABCD')
    expect(call).toBe(2)
  })

  it('maps the first and last characters of the alphabet', () => {
    expect(randomString(1, () => new Uint8Array([0]))).toBe('A')
    expect(randomString(1, () => new Uint8Array([65]))).toBe('~')
  })
})

describe('base64url', () => {
  it('uses the URL-safe alphabet without padding', () => {
    expect(base64url(new Uint8Array([251, 255]))).toBe('-_8')
    expect(base64url(new Uint8Array([0]))).toBe('AA')
  })
})

describe('codeChallenge', () => {
  it('matches the RFC 7636 example', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    expect(await codeChallenge(verifier)).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
  })

  it('hashes with the digest it is given', async () => {
    const digest = async (data: Uint8Array) => {
      const out = new Uint8Array(32)
      out.set(data.subarray(0, 32))
      return out.buffer
    }
    const challenge = await codeChallenge('abc', digest)
    expect(challenge).toBe(base64url(new Uint8Array([97, 98, 99, ...new Array(29).fill(0)])))
  })
})
