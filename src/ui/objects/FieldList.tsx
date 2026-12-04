import { cn } from '@/lib/utils'
import type { FieldRow } from './presets'

/** The labelled fields of an object. A value that is translated keeps its raw OSM value beside it. */
export function FieldList({ rows }: { rows: FieldRow[] }) {
  return (
    <dl className="rounded-lg bg-surface-sunken px-2.5 py-1">
      {rows.map((row) => (
        <div key={row.key} className="flex items-baseline gap-3 border-t border-border-subtle py-1.5 first:border-t-0">
          <dt className="w-[120px] shrink-0 text-ink-muted">{row.label}</dt>
          <dd className={cn('min-w-0 flex-1 break-words', row.raw === undefined && 'text-ink-subtle')}>
            {row.raw === undefined ? 'Not set' : row.text}
            {row.raw !== undefined && row.text !== row.raw && <span className="ui-code text-caption ml-1.5 text-ink-subtle">{row.raw}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
