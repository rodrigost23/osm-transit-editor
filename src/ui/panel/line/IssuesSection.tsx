import type { Issue } from '@/core/osm/structure'
import { cn } from '@/lib/utils'
import { PanelBody } from '../PanelBody'

export interface IssuesSectionProps {
  issues: { errors: Issue[]; warnings: Issue[] }
  /** Shows the place a problem is at on the map. */
  onOpen: (issue: Issue) => void
}

const ROW = 'flex min-h-10 w-full items-center rounded-md px-2 py-1.5 text-left text-[12px] leading-4'

/** The problems found in the route, errors first. A problem with a place on the map is a button that shows it. */
export function IssuesSection({ issues, onOpen }: IssuesSectionProps) {
  const count = issues.errors.length + issues.warnings.length
  const rows = (list: Issue[], tone: string, prefix: string) =>
    list.map((issue, index) =>
      issue.at ? (
        <li key={`${prefix}-${index}`}>
          <button
            type="button"
            onClick={() => onOpen(issue)}
            className={cn(ROW, 'cursor-pointer hover:bg-surface-hover focus-visible:shadow-focus focus-visible:outline-none', tone)}
          >
            {issue.message}
          </button>
        </li>
      ) : (
        <li key={`${prefix}-${index}`} className={cn(ROW, tone)}>
          {issue.message}
        </li>
      ),
    )
  return (
    <PanelBody className="text-[13px]">
      {count === 0 ? (
        <p className="text-ink-muted">No issues found in this route&apos;s tags.</p>
      ) : (
        <ul className="space-y-1">
          {rows(issues.errors, 'text-danger', 'error')}
          {rows(issues.warnings, 'text-ink', 'warning')}
        </ul>
      )}
    </PanelBody>
  )
}
