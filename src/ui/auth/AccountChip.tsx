import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { useOsmAccount } from './useOsmAccount'

// A small chip at the top right, beside the map's zoom control. It shows whether the user is logged in
// to OpenStreetMap, and its menu offers the matching action.
export function AccountChip() {
  const { account, error, login, logout } = useOsmAccount()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  // A click outside the chip, or Escape, closes the menu.
  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const loggedIn = account.status === 'in'
  const label =
    account.status === 'checking' ? 'Checking…' : account.status === 'out' ? 'Logged out' : (account.name ?? 'Logged in')

  return (
    <div ref={rootRef} className="absolute top-3 right-14 z-10 max-w-[calc(100vw-80px)]">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex h-8 max-w-full cursor-pointer items-center gap-2 rounded-full border border-border bg-surface px-3 text-[13px] leading-5 font-medium text-ink shadow-popover transition-colors duration-120 ease-out hover:bg-surface-hover focus-visible:outline-none focus-visible:shadow-focus"
      >
        <span
          aria-hidden
          className={cn('size-2.5 flex-none rounded-full', loggedIn ? 'bg-success' : 'bg-ink-subtle')}
        />
        <span className="truncate">
          <span className="sr-only">OpenStreetMap account: </span>
          {label}
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute top-full right-0 mt-1 w-64 rounded-lg border border-border bg-surface p-1 shadow-popover"
        >
          {account.status === 'in' ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false)
                logout()
              }}
              className="flex min-h-9 w-full cursor-pointer items-center rounded-md px-3 text-left text-[13px] font-medium text-ink hover:bg-surface-hover"
            >
              Log out
            </button>
          ) : (
            <button
              type="button"
              role="menuitem"
              disabled={account.status === 'checking'}
              onClick={() => void login()}
              className="flex min-h-9 w-full cursor-pointer items-center rounded-md px-3 text-left text-[13px] font-semibold text-ink hover:bg-surface-hover disabled:cursor-not-allowed disabled:text-ink-disabled"
            >
              Log in with OpenStreetMap
            </button>
          )}
          {error && (
            <p role="alert" className="px-3 pt-1 pb-2 text-caption text-danger">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
