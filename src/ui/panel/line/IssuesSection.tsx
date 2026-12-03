import type { checkTags } from '@/core/osm/tags'
import { PanelBody } from '../PanelBody'

export interface IssuesSectionProps {
  issues: ReturnType<typeof checkTags>
}

/** The problems found in the tags of the selected route, errors first. */
export function IssuesSection({ issues }: IssuesSectionProps) {
  const count = issues.errors.length + issues.warnings.length
  return (
    <PanelBody className="text-[13px]">
      {count === 0 ? (
        <p className="text-ink-muted">No issues found in this route&apos;s tags.</p>
      ) : (
        <ul className="space-y-1 text-[12px] leading-4">
          {issues.errors.map((message, index) => (
            <li key={`error-${index}`} className="text-danger">
              {message}
            </li>
          ))}
          {issues.warnings.map((message, index) => (
            <li key={`warning-${index}`} className="text-ink-muted">
              {message}
            </li>
          ))}
        </ul>
      )}
    </PanelBody>
  )
}
