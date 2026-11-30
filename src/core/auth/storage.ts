// Keeps the access token and the pending login in browser storage. Every call is guarded, because
// storage can be blocked or full. A failed read means "not logged in", and a failed write is reported to the caller.

export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** Present in localStorage until the user logs out. */
export const TOKEN_KEY = 'osm-transit-editor.osm-token'
/** Present in sessionStorage only between the login redirect and the callback. */
export const PENDING_KEY = 'osm-transit-editor.oauth-pending'

export function loadToken(store: KeyValueStore): string | null {
  try {
    return store.getItem(TOKEN_KEY) || null
  } catch {
    return null
  }
}

/** Returns false when the token could not be stored, so the caller can tell the user. */
export function saveToken(store: KeyValueStore, token: string): boolean {
  try {
    store.setItem(TOKEN_KEY, token)
    return true
  } catch {
    return false
  }
}

export function clearToken(store: KeyValueStore): void {
  try {
    store.removeItem(TOKEN_KEY)
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
