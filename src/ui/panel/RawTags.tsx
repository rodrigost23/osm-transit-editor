/** A collapsed, read-only list of key=value tags. Renders nothing when the object's tags were not loaded. */
export function RawTags({ tags }: { tags: Record<string, string> | null }) {
  if (!tags) return null
  const entries = Object.entries(tags)
  return (
    <details className="text-caption mt-1 text-ink-muted">
      <summary className="cursor-pointer">Tags ({entries.length})</summary>
      <ul className="ui-code mt-1 break-all">
        {entries.map(([key, value]) => (
          <li key={key}>
            {key}={value}
          </li>
        ))}
      </ul>
    </details>
  )
}
