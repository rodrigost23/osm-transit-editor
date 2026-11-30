import { Button } from '@/ui/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/ui/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useOsmAccount } from './useOsmAccount'
import { Alert, AlertDescription } from '@/ui/components/ui/alert'

// A small chip at the top right, beside the map's zoom control. Logged out, the chip itself starts the login.
// Logged in, it shows the display name and its menu offers log out.
export function AccountChip() {
  const { account, error, login, logout } = useOsmAccount()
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
          <Alert variant="destructive" className="max-w-64 px-2 py-1 text-right">
            <AlertDescription className="text-caption text-danger">{error}</AlertDescription>
          </Alert>
        )}
      </div>
    )
  }

  return (
    <div className="absolute top-3 right-14 z-10 max-w-[calc(100vw-80px)]">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button className={cn(chipClass, 'rounded-full')}>
            <span aria-hidden className="size-2.5 flex-none rounded-full bg-success" />
            <span className="truncate">
              <span className="sr-only">OpenStreetMap account: </span>
              {account.name ?? 'Logged in'}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem className="min-h-9 px-3 font-medium" onSelect={() => logout()}>
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
