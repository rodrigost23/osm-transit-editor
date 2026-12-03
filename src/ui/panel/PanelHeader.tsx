import type { ReactNode } from 'react'
import { Button } from '@/ui/components/ui/button'

export interface PanelHeaderProps {
  title: ReactNode
  subtitle?: ReactNode
  leading?: ReactNode
  trailing?: ReactNode
  back?: { label: string; onClick: () => void }
  /** Shown at the right end of the back row. */
  backTrailing?: ReactNode
}

/** The top of the left column: an optional back row, then the title with its leading and trailing slots. */
export function PanelHeader({ title, subtitle, leading, trailing, back, backTrailing }: PanelHeaderProps) {
  return (
    <header className="flex-none border-b border-border-subtle">
      {back && (
        <div className="flex items-center justify-between gap-2 px-2 pt-2">
          <Button variant="ghost" size="sm" onClick={back.onClick}>
            ← {back.label}
          </Button>
          {backTrailing}
        </div>
      )}
      <div className="flex items-start gap-3 px-4 py-3">
        {leading}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] leading-6 font-semibold">{title}</h2>
          {subtitle && <p className="text-caption text-ink-subtle">{subtitle}</p>}
        </div>
        {trailing}
      </div>
    </header>
  )
}
