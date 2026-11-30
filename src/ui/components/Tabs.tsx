import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'

export interface TabOption<T extends string> {
  id: T
  label: string
  /** Count shown as a pill after the label. */
  badge?: number
  /** A warning count is drawn in the warning colour. */
  tone?: 'neutral' | 'warning'
}

export interface TabsProps<T extends string> {
  options: TabOption<T>[]
  value: T
  onChange: (id: T) => void
  ariaLabel: string
}

/** Flat text tabs with an underline on the selected one. Left and right arrows move the selection. */
export function Tabs<T extends string>({ options, value, onChange, ariaLabel }: TabsProps<T>) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const step = event.key === 'ArrowRight' ? 1 : -1
    const index = options.findIndex((option) => option.id === value)
    const next = (index + step + options.length) % options.length
    onChange(options[next].id)
    refs.current[next]?.focus()
  }

  return (
    <div role="tablist" aria-label={ariaLabel} className="flex gap-5 border-b border-border-subtle px-4" onKeyDown={onKeyDown}>
      {options.map((option, index) => {
        const active = option.id === value
        return (
          <button
            key={option.id}
            ref={(node) => {
              refs.current[index] = node
            }}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.id)}
            className={cn(
              '-mb-px flex cursor-pointer items-center gap-1.5 border-b-2 py-2 text-[13px] leading-5 focus-visible:outline-none focus-visible:shadow-focus',
              active ? 'border-accent font-semibold text-ink' : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {option.label}
            {option.badge !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 text-[12px] leading-4',
                  option.tone === 'warning' ? 'bg-warning-tint text-warning' : 'bg-surface-pressed text-ink-muted',
                )}
              >
                {option.badge}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
