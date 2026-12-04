// Small geometry helpers shared by the loader, the map and the checks. Points are [lon, lat].
import type { OsmData } from './model'

export type LonLat = [number, number]

/** The points of a way, from the nodes that are loaded. Nodes missing from the data are skipped. */
export function wayPoints(data: OsmData, nodeIds: readonly number[]): LonLat[] {
  const points: LonLat[] = []
  for (const id of nodeIds) {
    const node = data.nodes.get(id)
    if (node && Number.isFinite(node.lat) && Number.isFinite(node.lon)) points.push([node.lon, node.lat])
  }
  return points
}

/** The average of the points, as { lat, lon }. Undefined for no points. */
export function centreOf(points: readonly LonLat[]): { lat: number; lon: number } | undefined {
  if (points.length === 0) return undefined
  return {
    lon: points.reduce((sum, point) => sum + point[0], 0) / points.length,
    lat: points.reduce((sum, point) => sum + point[1], 0) / points.length,
  }
}

/** Metres between two points, on a flat earth: accurate enough for the short distances of a station. */
export function metresBetween(a: LonLat, b: LonLat): number {
  const dx = (b[0] - a[0]) * 111_320 * Math.cos((a[1] * Math.PI) / 180)
  const dy = (b[1] - a[1]) * 110_574
  return Math.hypot(dx, dy)
}
