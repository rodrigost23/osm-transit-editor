import type { Tags } from '@/core/osm/model'

/** Every raw tag of the object as key=value, collapsed by default. Read only for now. */
export function TagList({ tags }: { tags: Tags | null }) {
  if (!tags) return <p className="text-caption text-ink-subtle">Tags not loaded yet.</p>
  const entries = Object.entries(tags).sort(([a], [b]) => a.localeCompare(b))
  return (
    <details className="rounded-lg border border-border px-2.5 py-2">
      <summary className="cursor-pointer text-[13px] font-semibold">
        All tags <span className="ui-code font-normal text-ink-subtle">{entries.length}</span>
      </summary>
      <ul className="ui-code mt-2 space-y-0.5 text-[12px] break-all">
        {entries.map(([key, value]) => (
          <li key={key}>
            {key}={value}
          </li>
        ))}
      </ul>
    </details>
  )
}
