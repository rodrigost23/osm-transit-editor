import { useCallback, useEffect, useState } from 'react'
import { fetchDisplayName, UnauthorizedError } from '@/core/auth/account'
import { startLogin, LoginError } from '@/core/auth/login'
import { clearToken, loadToken } from '@/core/auth/storage'
import { config } from '@/core/config'
import { browserStorage } from './browser-storage'
import { loginSettings } from './settings'

export type Account =
  | { status: 'checking' }
  | { status: 'out' }
  /** The name is null when the account could not be read but the token is still kept. */
  | { status: 'in'; name: string | null }

export interface OsmAccount {
  account: Account
  error: string | null
  login: () => Promise<void>
  logout: () => void
}

/** The logged-in user, read with the stored token. A refused token logs the user out. */
export function useOsmAccount(): OsmAccount {
  // Without a stored token there is nothing to check, so the account starts logged out.
  const [token] = useState(() => loadToken(browserStorage('localStorage')))
  const [account, setAccount] = useState<Account>(() => (token ? { status: 'checking' } : { status: 'out' }))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    fetchDisplayName(config.osmApiUrl, token, fetch, controller.signal).then(
      (name) => {
        if (!controller.signal.aborted) setAccount({ status: 'in', name })
      },
      (failure: unknown) => {
        if (controller.signal.aborted) return
        if (failure instanceof UnauthorizedError) {
          clearToken(browserStorage('localStorage'))
          setAccount({ status: 'out' })
        } else {
          setAccount({ status: 'in', name: null })
        }
      },
    )
    return () => controller.abort()
  }, [token])

  const login = useCallback(async () => {
    setError(null)
    try {
      const url = await startLogin(loginSettings(window.location.origin, import.meta.env.BASE_URL), browserStorage('sessionStorage'))
      window.location.assign(url)
    } catch (failure) {
      setError(failure instanceof LoginError ? failure.message : 'The login could not start.')
    }
  }, [])

  const logout = useCallback(() => {
    clearToken(browserStorage('localStorage'))
    setError(null)
    setAccount({ status: 'out' })
  }, [])

  return { account, error, login, logout }
}
