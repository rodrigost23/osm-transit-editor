import { Button } from '@/ui/components/ui/button'

/** The reload button of the left column's headers. It shows a spinner while `loading`. */
export function ReloadButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" aria-busy={loading} onClick={onClick}>
      {loading ? (
        <>
          <span aria-hidden className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
          Loading…
        </>
      ) : (
        '↻ Reload'
      )}
    </Button>
  )
}
