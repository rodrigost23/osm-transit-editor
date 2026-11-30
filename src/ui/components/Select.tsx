import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useDismiss } from './useDismiss'

export interface SelectOption<T extends string | number> {
  id: T
  label: ReactNode
  /** Second line, in the code font. */
  description?: ReactNode
  /** Options with the same group sit under one heading. */
  group?: string
  /** Optional pill at the right, such as an issue count. */
  badge?: ReactNode
}

export interface SelectProps<T extends string | number> {
  options: SelectOption<T>[]
  value: T
  onChange: (id: T) => void
  ariaLabel: string
  /** Show a filter field when there are more options than this. Default 6. */
  filterAbove?: number
  className?: string
}

function plainText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  return ''
}

/** A single-choice field with a list that opens below it. With one option it is shown flat and cannot open. */
export function Select<T extends string | number>({ options, value, onChange, ariaLabel, filterAbove = 6, className }: SelectProps<T>) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const optionId = (index: number) => `${listId}-option-${index}`
  const selected = options.find((option) => option.id === value)
  const flat = options.length <= 1
  const filterable = options.length > filterAbove

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return options
    return options.filter((option) => `${plainText(option.label)} ${plainText(option.description)}`.toLowerCase().includes(needle))
  }, [options, query])

  // Focus stays on the trigger or the filter field; the highlighted option is announced through aria-activedescendant.
  const activeDescendant = open && active >= 0 && visible[active] ? optionId(active) : undefined

  const close = () => {
    setOpen(false)
    setQuery('')
  }
  useDismiss(rootRef, open, close)

  const choose = (option: SelectOption<T>) => {
    onChange(option.id)
    close()
    triggerRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => (visible.length === 0 ? -1 : (index + step + visible.length) % visible.length))
    } else if (event.key === 'Enter' && active >= 0 && visible[active]) {
      event.preventDefault()
      choose(visible[active])
    }
  }

  const toggle = () => {
    if (flat) return
    setActive(-1)
    setOpen((isOpen) => !isOpen)
  }

  return (
    <div ref={rootRef} className={cn('relative min-w-0', className)} onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup={flat ? undefined : 'listbox'}
        aria-expanded={flat ? undefined : open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={activeDescendant}
        aria-label={ariaLabel}
        onClick={toggle}
        className={cn(
          'flex w-full min-w-0 items-center gap-2 rounded-md border px-2.5 py-1.5 text-left focus-visible:outline-none focus-visible:shadow-focus',
          flat ? 'cursor-default border-border bg-surface-sunken' : 'cursor-pointer border-border-control bg-surface hover:bg-surface-hover',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 block text-[13px] leading-5 font-semibold text-ink" title={plainText(selected?.label) || undefined}>
            {selected?.label}
          </span>
          {selected?.description && <span className="ui-code block truncate text-ink-subtle">{selected.description}</span>}
        </span>
        {!flat && <ChevronDown aria-hidden className={cn('size-4 flex-none text-ink-muted transition-transform', open && 'rotate-180')} />}
      </button>

      {open && (
        <div className="absolute top-full right-0 left-0 z-20 mt-1 flex max-h-[40vh] flex-col rounded-lg border border-border bg-surface p-1 shadow-popover">
          {filterable && (
            <input
              autoFocus
              type="text"
              placeholder="Filter"
              aria-label="Filter options"
              aria-controls={listId}
              aria-activedescendant={activeDescendant}
              role="combobox"
              aria-expanded
              aria-autocomplete="list"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(-1)
              }}
              className="mb-1 h-8 rounded-md border border-border-control bg-surface px-2 text-[13px] text-ink focus-visible:outline-none focus-visible:shadow-focus"
            />
          )}
          <div id={listId} role="listbox" aria-label={ariaLabel} className="min-h-0 overflow-y-auto">
            {visible.map((option, index) => {
              const isSelected = option.id === value
              const heading = option.group && (index === 0 || visible[index - 1].group !== option.group) ? option.group : null
              return (
                <div key={String(option.id)}>
                  {heading && <div className="ui-overline px-2 pt-2">{heading}</div>}
                  <div
                    id={optionId(index)}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => choose(option)}
                    onMouseEnter={() => setActive(index)}
                    className={cn(
                      'flex min-h-10 cursor-pointer items-center gap-2 rounded-md border px-2 py-1.5',
                      isSelected ? 'border-accent bg-accent-tint' : 'border-transparent hover:bg-surface-hover',
                      index === active && !isSelected && 'bg-surface-hover',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] leading-5 font-semibold text-ink">{option.label}</span>
                      {option.description && <span className="ui-code block truncate text-ink-subtle">{option.description}</span>}
                    </span>
                    {option.badge}
                  </div>
                </div>
              )
            })}
            {visible.length === 0 && <div className="px-2 py-2 text-[13px] text-ink-subtle">No matches</div>}
          </div>
        </div>
      )}
    </div>
  )
}
