import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface ObjectRowProps {
  icon: ReactNode
  name: ReactNode
  caption?: ReactNode
  note?: string
  dashed?: boolean
  /** Opens the object. Without it the row only shows, and is not a button. */
  onSelect?: () => void
  /** Anything under the caption that is part of the row's button, such as small chips. */
  children?: ReactNode
  /** Links and tags under the row. Outside the button, so a click on them does not select the object. */
  footer?: ReactNode
}

/** A row of an object list: marker, name, caption and a note. The row itself is a button that selects the object. */
export function ObjectRow({ icon, name, caption, note, dashed, onSelect, children, footer }: ObjectRowProps) {
  const body = (
    <>
      <span className="flex w-[22px] shrink-0 justify-center">{icon}</span>
      <span className="min-w-0 flex-1 break-words">
        {name}
        {caption && <span className="text-caption block text-ink-subtle">{caption}</span>}
        {children}
      </span>
      {note && <span className="text-caption shrink-0 rounded-sm border border-border px-1.5 text-ink-muted">{note}</span>}
    </>
  )
  return (
    <li className={cn('border-t border-border-subtle first:border-t-0', dashed && 'text-ink-subtle')}>
      {onSelect ? (
        <button
          type="button"
          onClick={onSelect}
          className="flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-2 text-left hover:bg-surface-hover focus-visible:outline-none focus-visible:shadow-focus"
        >
          {body}
        </button>
      ) : (
        <div className="flex items-center gap-2.5 px-2.5 py-2">{body}</div>
      )}
      {footer && <div className="text-caption px-2.5 pb-2 pl-[42px] text-ink-muted">{footer}</div>}
    </li>
  )
}
