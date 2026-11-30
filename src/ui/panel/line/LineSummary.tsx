import { ColourSwatch } from '../TagsForm'
import { Button } from '@/ui/components/ui/button'

export interface LineSummaryProps {
  colour: string
  colourValid: boolean
  /** Whether the line has a route_master, the only element with an Edit line section. */
  hasMaster: boolean
  editing: boolean
  onToggleEdit: () => void
}

/** The line's colour, and the button that opens its Edit line section. */
export function LineSummary({ colour, colourValid, hasMaster, editing, onToggleEdit }: LineSummaryProps) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-2">
      <span className="flex min-w-0 items-center gap-2 text-[12px] text-ink-muted">
        <ColourSwatch value={colourValid ? colour : ''} />
        <span className="ui-code">{colour}</span>
      </span>
      {hasMaster && (
        <Button variant="neutral" size="sm" aria-expanded={editing} onClick={onToggleEdit}>
          Edit line
        </Button>
      )}
    </div>
  )
}
