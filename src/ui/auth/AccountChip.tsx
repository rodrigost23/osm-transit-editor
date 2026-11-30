import { useEffect, useRef, useState } from 'react'
import { Button } from '@/ui/components/ui/button'
import { cn } from '@/lib/utils'
import { useOsmAccount } from './useOsmAccount'

// A small chip at the top right, beside the map's zoom control. Logged out, the chip itself starts the login.
// Logged in, it shows the display name and its menu offers log out.
export function AccountChip() {
  const { account, error, login, logout } = useOsmAccount()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuOpen = open && account.status === 'in'

  // A click outside the chip, or Escape, closes the menu.
  useEffect(() => {
    if (!menuOpen) return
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
  }, [menuOpen])

  const chipClass =
    'flex h-8 max-w-full cursor-pointer items-center gap-2 rounded-full border border-border bg-surface px-3 text-[13px] leading-5 font-medium text-ink shadow-popover transition-colors duration-120 ease-out hover:bg-surface-hover focus-visible:outline-none focus-visible:shadow-focus disabled:cursor-progress disabled:text-ink-subtle'

  if (account.status !== 'in') {
    const checking = account.status === 'checking'
    return (
      <div className="absolute top-3 right-14 z-10 flex max-w-[calc(100vw-80px)] flex-col items-end gap-1">
        <Button
          disabled={checking}
          onClick={() => void login()}
          className={cn(chipClass, 'rounded-full')}
        >
          <span aria-hidden className="size-2.5 flex-none rounded-full bg-ink-subtle" />
          <span className="truncate">{checking ? 'Checking…' : 'Log in'}</span>
        </Button>
        {error && (
          <p role="alert" className="max-w-64 rounded-md bg-surface px-2 py-1 text-right text-caption text-danger shadow-popover">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <div ref={rootRef} className="absolute top-3 right-14 z-10 max-w-[calc(100vw-80px)]">
      <Button
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setOpen((value) => !value)}
        className={cn(chipClass, 'rounded-full')}
      >
        <span aria-hidden className="size-2.5 flex-none rounded-full bg-success" />
        <span className="truncate">
          <span className="sr-only">OpenStreetMap account: </span>
          {account.name ?? 'Logged in'}
        </span>
      </Button>
      {menuOpen && (
        <div role="menu" className="absolute top-full right-0 mt-1 w-40 rounded-lg border border-border bg-surface p-1 shadow-popover">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              logout()
            }}
            className={cn('flex min-h-9 w-full cursor-pointer items-center rounded-md px-3 text-left text-[13px] font-medium text-ink hover:bg-surface-hover')}
          >
            Log out
          </button>
        </div>
      )}
    </div>
  )
}
