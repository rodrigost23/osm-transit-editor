import { ExternalLink } from 'lucide-react'
import { osmLink } from './osm-link'

/** The `type id` of an OSM object as a link to its page on osm.org, opened in a new tab. */
export function OsmId({ type, id, className }: { type: string; id: number; className?: string }) {
  return (
    <a
      href={osmLink(type, id)}
      target="_blank"
      rel="noopener noreferrer"
      title={`Open ${type} ${id} in OSM`}
      className={`ui-code inline-flex items-center gap-0.5 text-accent underline ${className ?? ''}`}
    >
      {type} {id}
      <ExternalLink aria-hidden className="size-3" />
    </a>
  )
}
