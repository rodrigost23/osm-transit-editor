import { cn } from '@/lib/utils'

export interface SegmentedProps<T extends string> {
  options: { id: T; label: string }[]
  value: T
  onChange: (value: T) => void
  ariaLabel: string
}

/** A row of toggle buttons where one is pressed. Used for the sections of a route. */
export function Segmented<T extends string>({ options, value, onChange, ariaLabel }: SegmentedProps<T>) {
  return (
    <div className="flex gap-0.5 rounded-lg bg-surface-sunken p-0.5" role="group" aria-label={ariaLabel}>
      {options.map((option) => {
        const active = value === option.id
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.id)}
            className={cn(
              'h-7 flex-1 cursor-pointer rounded-md border px-2 text-[12px] leading-4 font-medium focus-visible:outline-none focus-visible:shadow-focus',
              active ? 'border-transparent bg-surface font-semibold text-ink shadow-control' : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
