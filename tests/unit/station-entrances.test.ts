import { describe, expect, it } from 'vitest'
import { entranceUse } from '@/core/data/station-entrances'

describe('entranceUse', () => {
  it('reads entry and exit restrictions from the role', () => {
    expect(entranceUse('stop_entry_only')).toBe('entry')
    expect(entranceUse('exit_only')).toBe('exit')
    expect(entranceUse('')).toBe('both')
    expect(entranceUse(undefined)).toBe('both')
  })
})
