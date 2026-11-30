import { Bus, CableCar, Route, Ship, TrainFront, TrainFrontTunnel, TrainTrack, TramFront, type LucideIcon } from 'lucide-react'

/** The icon for each value of a route's route tag. Each rail mode has its own icon; unknown modes get the generic route icon. */
const MODE_ICONS: Record<string, LucideIcon> = {
  subway: TrainFrontTunnel,
  train: TrainFront,
  monorail: CableCar,
  light_rail: TrainTrack,
  tram: TramFront,
  bus: Bus,
  ferry: Ship,
}

/** The transport mode of a route as an icon in the current text colour. Its label is the mode's text, shown next to it. */
export function ModeIcon({ mode, className }: { mode: string; className?: string }) {
  const Icon = MODE_ICONS[mode] ?? Route
  return <Icon aria-hidden="true" focusable="false" size={14} strokeWidth={2} className={className} />
}
