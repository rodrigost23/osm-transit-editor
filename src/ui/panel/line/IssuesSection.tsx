import { ChevronRight, CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react'
import type { Issue } from '@/core/osm/structure'
import { cn } from '@/lib/utils'
import { PanelBody } from '../PanelBody'
import { OsmId } from '../OsmId'

export interface IssuesSectionProps {
  /** The problems in the route's stops and shape. */
  structure: { errors: Issue[]; warnings: Issue[] }
  /** The problems in the route's tags. */
  tags: { errors: Issue[]; warnings: Issue[] }
  /** Shows the place a problem is at on the map. */
  onOpen: (issue: Issue) => void
}

type Severity = 'error' | 'warning'

const ROW = 'relative grid grid-cols-[18px_1fr_auto] items-center gap-x-2 rounded-md py-2 pr-2 pl-3 text-left text-[13px] leading-[18px]'

/** A problem row: the message, where it is, and "Show" when it has a place on the map. */
function IssueRow({ issue, severity, onOpen }: { issue: Issue; severity: Severity; onOpen: (issue: Issue) => void }) {
  const bar = severity === 'error' ? 'before:bg-danger' : 'before:bg-warning'
  const content = (
    <>
      {severity === 'error' ? <CircleAlert aria-hidden className="size-4 text-danger" /> : <TriangleAlert aria-hidden className="size-4 text-warning" />}
      <span className="font-medium">
        <span className="sr-only">{severity === 'error' ? 'Error: ' : 'Warning: '}</span>
        {issue.message}
        {issue.fix && <span className="text-caption block font-normal text-ink-muted">{issue.fix}</span>}
      </span>
      {issue.at && <span className="text-caption flex items-center text-ink-subtle opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100">
          Show <ChevronRight aria-hidden className="size-3.5" />
        </span>}
    </>
  )
  const link = issue.object && (
    <div className="pb-1 pl-9 text-[11px]">
      <OsmId type={issue.object.type} id={issue.object.id} />
    </div>
  )
  const base = cn(ROW, 'before:absolute before:inset-y-0 before:left-0 before:w-[3px]', bar)
  return issue.at ? (
    <li>
      <button
        type="button"
        onClick={() => onOpen(issue)}
        className={cn(base, 'group w-full cursor-pointer hover:bg-surface-hover focus-visible:shadow-focus focus-visible:outline-none')}
      >
        {content}
      </button>
      {link}
    </li>
  ) : (
    <li>
      <div className={base}>{content}</div>
      {link}
    </li>
  )
}

/** One group of problems under a heading with its count, errors first. */
function Group({ title, issues, onOpen }: { title: string; issues: IssuesSectionProps['tags']; onOpen: (issue: Issue) => void }) {
  const total = issues.errors.length + issues.warnings.length
  if (total === 0) return null
  return (
    <section className="space-y-1">
      <h3 className="text-caption flex justify-between pt-2 font-semibold tracking-wide text-ink-subtle uppercase">
        {title}
        <span>{total}</span>
      </h3>
      <ul className="space-y-1">
        {issues.errors.map((issue, index) => (
          <IssueRow key={`error-${index}`} issue={issue} severity="error" onOpen={onOpen} />
        ))}
        {issues.warnings.map((issue, index) => (
          <IssueRow key={`warning-${index}`} issue={issue} severity="warning" onOpen={onOpen} />
        ))}
      </ul>
    </section>
  )
}

/** The problems found in the route, grouped by what they concern, with a count of errors and warnings on top. */
export function IssuesSection({ structure, tags, onOpen }: IssuesSectionProps) {
  const errors = structure.errors.length + tags.errors.length
  const warnings = structure.warnings.length + tags.warnings.length
  if (errors + warnings === 0) {
    return (
      <PanelBody className="text-[13px]">
        <p className="flex items-center gap-2 rounded-lg bg-success-tint px-3 py-2.5 text-success">
          <CircleCheck aria-hidden className="size-4" /> Nothing to fix in this route.
        </p>
        <p className="text-caption mt-2 text-ink-subtle">Checked: stop order and position, platforms, route tags and name.</p>
      </PanelBody>
    )
  }
  return (
    <PanelBody className="space-y-2 text-[13px]">
      <p className="text-caption text-ink-muted">
        <b className="text-ink">{errors}</b> {errors === 1 ? 'error' : 'errors'} · <b className="text-ink">{warnings}</b>{' '}
        {warnings === 1 ? 'warning' : 'warnings'}
      </p>
      <Group title="Stops and shape" issues={structure} onOpen={onOpen} />
      <Group title="Tags" issues={tags} onOpen={onOpen} />
    </PanelBody>
  )
}
