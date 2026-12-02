import type { RouteSource } from '@/core/data/geojson'
import { MASTER_SET } from '@/core/osm/route-fields'
import type { TagsFormProps } from '../TagsForm'
import { TagsForm } from '../TagsForm'
import { Checkbox } from '@/ui/components/ui/checkbox'
import { Label } from '@/ui/components/ui/label'

export interface MasterEditorProps {
  master: Pick<RouteSource, 'id' | 'tags'>
  routeCount: number
  alsoRoutes: boolean
  onAlsoRoutesChange: (value: boolean) => void
  base: Record<string, string> | undefined
  loggedIn: boolean
  suggestions: TagsFormProps['suggestions']
  onEdit: TagsFormProps['onEdit']
}

/** The Edit line form: the route_master's tags, with the option to apply shared tags to every route. */
export function MasterEditor({ master, routeCount, alsoRoutes, onAlsoRoutesChange, base, loggedIn, suggestions, onEdit }: MasterEditorProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto border-b border-border-subtle">
      <Label className="flex items-center gap-2 px-4 pt-3 text-[12px] font-normal text-ink-muted">
        <Checkbox checked={alsoRoutes} onCheckedChange={(checked) => onAlsoRoutesChange(checked === true)} />
        Also apply to the {routeCount} route{routeCount === 1 ? '' : 's'}
      </Label>
      <TagsForm
        key={master.id}
        id={master.id}
        tags={master.tags}
        base={base}
        set={MASTER_SET}
        loggedIn={loggedIn}
        label=" (master)"
        suggestions={suggestions}
        onEdit={onEdit}
      />
    </div>
  )
}
