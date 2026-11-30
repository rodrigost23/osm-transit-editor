import type { KeyValueStore } from '@/core/auth/storage'

// Reads the window's storage on each call, so a blocked storage throws inside the caller's guard instead of here.
export function browserStorage(name: 'localStorage' | 'sessionStorage'): KeyValueStore {
  return {
    getItem: (key) => window[name].getItem(key),
    setItem: (key, value) => window[name].setItem(key, value),
    removeItem: (key) => window[name].removeItem(key),
  }
}
