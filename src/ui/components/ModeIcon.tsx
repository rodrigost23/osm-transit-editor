import { Bus, Route, Ship, TrainFront, TrainTrack, TramFront, type LucideIcon } from 'lucide-react'

/** The icon for each value of a route's route tag. Unknown modes get the generic route icon. */
const MODE_ICONS: Record<string, LucideIcon> = {
  subway: TrainFront,
  light_rail: TramFront,
  tram: TramFront,
  train: TrainFront,
  monorail: TrainTrack,
  bus: Bus,
  ferry: Ship,
}

/** The transport mode of a route as an icon in the current text colour. Its label is the mode's text, shown next to it. */
export function ModeIcon({ mode, className }: { mode: string; className?: string }) {
  const Icon = MODE_ICONS[mode] ?? Route
  return <Icon aria-hidden="true" focusable="false" size={14} strokeWidth={2} className={className} />
}
