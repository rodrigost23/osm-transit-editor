import { Bus, CableCar, Route, Ship, TrainFront, TrainFrontTunnel, TrainTrack, TramFront, type LucideIcon } from 'lucide-react'

/** The icon for each value of a route's route tag. Each rail mode has its own icon; unknown modes get the generic route icon. */
export const MODE_ICONS: Record<string, LucideIcon> = {
  subway: TrainFrontTunnel,
  train: TrainFront,
  monorail: CableCar,
  light_rail: TrainTrack,
  tram: TramFront,
  bus: Bus,
  ferry: Ship,
}

/** The icon of a route mode, or the generic route icon. */
export function iconForMode(mode: string): LucideIcon {
  return MODE_ICONS[mode] ?? Route
}
