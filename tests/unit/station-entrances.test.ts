import { describe, expect, it } from 'vitest'
import type { StopAreaMember } from '@/core/data/route'
import { compassDirection, entranceInfos, entranceUse, groupEntrances } from '@/core/data/station-entrances'

const STOP: [number, number] = [-43.2, -22.9]

function entrance(id: number, role: string, dLon: number, dLat: number, name = 'Uruguai'): StopAreaMember {
  return { key: `node/${id}` as StopAreaMember['key'], role, name, kind: 'Entrance', lon: STOP[0] + dLon, lat: STOP[1] + dLat }
}

describe('entranceUse', () => {
  it('reads entry and exit restrictions from the role', () => {
    expect(entranceUse('stop_entry_only')).toBe('entry')
    expect(entranceUse('exit_only')).toBe('exit')
    expect(entranceUse('')).toBe('both')
    expect(entranceUse(undefined)).toBe('both')
  })
})

describe('compassDirection', () => {
  it('names the side of the stop', () => {
    expect(compassDirection(STOP, [STOP[0], STOP[1] + 0.001])).toBe('N')
    expect(compassDirection(STOP, [STOP[0] + 0.001, STOP[1]])).toBe('E')
    expect(compassDirection(STOP, [STOP[0] - 0.001, STOP[1] - 0.001])).toBe('SW')
  })
})

describe('entranceInfos and groupEntrances', () => {
  const members = [entrance(1, '', 0, 0.0005), entrance(2, 'exit_only', 0.0003, 0.0003), entrance(3, 'entry_only', 0.001, 0), { ...entrance(4, '', 0, 0), kind: 'Platform' }, entrance(5, '', 0, -0.0002, 'Central')]
  const tags: Record<string, Record<string, string>> = { 'node/1': { ref: 'A1', wheelchair: 'yes' }, 'node/2': { ref: 'A2' } }
  const infos = entranceInfos(members, STOP, (key) => tags[key] ?? null)

  it('keeps only entrances, with ref, use, distance and notes', () => {
    expect(infos.map((info) => info.key)).toEqual(['node/1', 'node/2', 'node/3', 'node/5'])
    expect(infos[0]).toMatchObject({ ref: 'A1', use: 'both', direction: 'N', notes: ['wheelchair=yes'] })
    expect(infos[1].use).toBe('exit')
    expect(infos[0].metres).toBeGreaterThan(40)
  })

  it('groups entrances by name, nearest first, and counts what tells them apart', () => {
    const groups = groupEntrances(infos)
    expect(groups.map((group) => group.name)).toEqual(['Uruguai', 'Central'])
    const group = groups[0]
    expect(group.entrances.map((item) => item.key)).toEqual(['node/2', 'node/1', 'node/3'])
    expect(group).toMatchObject({ entry: 1, exit: 1, both: 1, withoutRef: 1 })
  })
})
