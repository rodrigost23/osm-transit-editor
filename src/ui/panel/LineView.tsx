// The selected line in the left column: the route_master with its Edit line section, a select for the route
// with its direction toggle, and the Stations, Tags and Issues of the selected route.
import { useState } from 'react'
import { modeLabel, type RouteSource, type Stop } from '@/core/data/geojson'
import { lineColour, lineHeader } from '@/core/data/lines'
import { resolveColour } from '@/core/data/colour'
import { ROUTE_SET } from '@/core/osm/route-fields'
import { checkTags, type TagEntry } from '@/core/osm/tags'
import { loadToken } from '@/core/auth/storage'
import { browserStorage } from '@/ui/auth/browser-storage'
import { displayLineName } from '@/ui/format'
import { LineBadge } from '@/ui/components/LineBadge'
import { NetworkLogo } from '@/ui/components/NetworkLogo'
import { ModeIcon } from '@/ui/components/ModeIcon'
import { PanelShell } from './PanelShell'
import { PanelHeader } from './PanelHeader'
import { Tabs, TabsList, TabsTrigger } from '@/ui/components/ui/tabs'
import { Badge } from '@/ui/components/ui/badge'
import { TagsForm, type TagsFormProps } from './TagsForm'
import { osmLink } from './osm-link'
import { LineSummary } from './line/LineSummary'
import { MasterEditor } from './line/MasterEditor'
import { RouteSelect } from './line/RouteSelect'
import { StationsSection } from './line/StationsSection'
import { IssuesSection } from './line/IssuesSection'

type Section = 'stations' | 'tags' | 'issues'

/** Tags that the routes of a line usually share. Edited on the line, they can be applied to every route as well. */
const SHARED_KEYS = ['colour', 'network', 'operator']

export interface LineViewProps {
  line: RouteSource
  /** Every route of the line, one per direction. */
  variants: RouteSource[]
  onChooseVariant: (variant: RouteSource) => void
  onChooseStop: (stop: Stop) => void
  onBack: () => void
  /** The server's tags for a relation before its pending edits, or undefined. */
  baseOf: (relationId: number) => Record<string, string> | undefined
  /** Applies tags to a relation as an edit. The same coalesce key joins consecutive edits into one undo step. */
  onEdit: (relationId: number, current: Record<string, string>, tags: Record<string, string>, coalesce: string | null, name: string) => void
}

export function LineView({ line, variants, onChooseVariant, onChooseStop, onBack, baseOf, onEdit }: LineViewProps) {
  const [section, setSection] = useState<Section>('stations')
  const [editingLine, setEditingLine] = useState(false)
  const [alsoRoutes, setAlsoRoutes] = useState(true)
  const [loggedIn] = useState(() => loadToken(browserStorage('localStorage')) !== null)
  const current = variants.find((variant) => variant.id === line.id) ?? line
  const header = lineHeader(line)
  const master = line.master ?? null
  const colour = lineColour(header)
  const stops = (current.stops ?? []).filter((stop) => stop.name)
  const entries: TagEntry[] = Object.entries(current.tags).map(([key, value]) => ({ key, value }))
  const issues = checkTags(entries)
  const issueCount = issues.errors.length + issues.warnings.length
  const colourValid = resolveColour(colour).valid
  // Network and operator values the line's routes already use, offered as suggestions.
  const suggestions: TagsFormProps['suggestions'] = {
    network: [...new Set(variants.map((route) => route.tags.network).filter((value): value is string => Boolean(value)))],
    operator: [...new Set(variants.map((route) => route.tags.operator).filter((value): value is string => Boolean(value)))],
  }

  // A line edit that changes a shared tag is applied to each route too, when the box is ticked.
  const editLine: TagsFormProps['onEdit'] = (relationId, currentTags, tags, coalesce, name) => {
    onEdit(relationId, currentTags, tags, coalesce, name)
    if (!alsoRoutes || master === null || relationId !== master.id) return
    for (const route of variants) {
      const next = { ...route.tags }
      let changed = false
      for (const key of SHARED_KEYS) {
        if ((currentTags[key] ?? '') === (tags[key] ?? '')) continue
        changed = true
        if (tags[key] === undefined) delete next[key]
        else next[key] = tags[key]
      }
      // A route keeps its own name: the master's "(master)" label is not its name.
      if (changed) onEdit(route.id, route.tags, next, coalesce, route.tags.name || route.tags.ref || `Relation ${route.id}`)
    }
  }

  return (
    <PanelShell
      label={displayLineName(header)}
      fill
      header={
        <PanelHeader
          back={{ label: 'Lines', onClick: onBack }}
          leading={<LineBadge colour={colour} reference={header.tags.ref || '?'} className="mt-0.5 min-w-7 text-[13px]" />}
          title={displayLineName(header)}
          subtitle={
            <>
              <span className="ui-code">
                {master ? (
                  <>
                    route_master{' '}
                    <a className="text-accent underline" href={osmLink('relation', master.id)} target="_blank" rel="noopener noreferrer">
                      {master.id}
                    </a>
                  </>
                ) : (
                  'No route_master'
                )}{' '}
                · {variants.length} route{variants.length === 1 ? '' : 's'}
              </span>
              <span className="flex items-center gap-1">
                <ModeIcon mode={header.tags.route ?? ''} className="flex-none" />
                <span>{modeLabel(current)}</span>
              </span>
            </>
          }
          trailing={<NetworkLogo tags={header.tags} size={24} className="mt-0.5 flex-none self-center object-contain" />}
        />
      }
    >
      <LineSummary
        colour={colour}
        colourValid={colourValid}
        hasMaster={master !== null}
        editing={editingLine}
        onToggleEdit={() => setEditingLine((open) => !open)}
      />
      {master && editingLine && (
        <MasterEditor
          master={master}
          routeCount={variants.length}
          alsoRoutes={alsoRoutes}
          onAlsoRoutesChange={setAlsoRoutes}
          base={baseOf(master.id)}
          loggedIn={loggedIn}
          suggestions={suggestions}
          onEdit={editLine}
        />
      )}
      <RouteSelect variants={variants} currentId={current.id} onChoose={onChooseVariant} />
      <div className="px-4 pt-2 pb-3">
      <Tabs value={section} onValueChange={(value) => setSection(value as Section)}>
        <TabsList aria-label="Route sections">
          <TabsTrigger value="stations">
            Stations <Badge>{stops.length}</Badge>
          </TabsTrigger>
          <TabsTrigger value="tags">Tags</TabsTrigger>
          <TabsTrigger value="issues">
            Issues {issueCount > 0 && <Badge variant="warning">{issueCount}</Badge>}
          </TabsTrigger>
        </TabsList>
      </Tabs>
      </div>

      {section === 'stations' && <StationsSection stops={stops} variants={variants} current={current} onChooseStop={onChooseStop} />}
      {section === 'tags' && (
        <div className="flex min-h-0 flex-1 flex-col">
          <TagsForm key={current.id} id={current.id} tags={current.tags} base={baseOf(current.id)} set={ROUTE_SET} loggedIn={loggedIn} label="" suggestions={suggestions} onEdit={onEdit} />
        </div>
      )}
      {section === 'issues' && <IssuesSection issues={issues} />}
    </PanelShell>
  )
}
