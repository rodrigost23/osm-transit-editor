import { describe, expect, it } from 'vitest'
import { backAction, resolvePanelView, type PanelState } from '@/core/map/panel-view'

const none: PanelState = { hasLine: false, hasStation: false, changesOpen: false, pendingCount: 0 }

describe('resolvePanelView', () => {
  it('shows the lines list when nothing is selected', () => {
    expect(resolvePanelView(none)).toBe('lines')
  })

  it('shows the line when a line is selected', () => {
    expect(resolvePanelView({ ...none, hasLine: true })).toBe('line')
  })

  it('shows the station when a station of the selected line is selected', () => {
    expect(resolvePanelView({ ...none, hasLine: true, hasStation: true })).toBe('station')
  })

  it('shows the changes when changes are open and there are pending edits', () => {
    expect(resolvePanelView({ ...none, changesOpen: true, pendingCount: 2 })).toBe('changes')
    expect(resolvePanelView({ hasLine: true, hasStation: true, changesOpen: true, pendingCount: 1 })).toBe('changes')
  })

  it('falls back to the lines list when changes are open but nothing is pending', () => {
    expect(resolvePanelView({ ...none, changesOpen: true })).toBe('lines')
  })

  it('falls back to the selected line when changes are open with nothing pending', () => {
    expect(resolvePanelView({ ...none, hasLine: true, changesOpen: true })).toBe('line')
  })

  it('falls back to the selected station when changes are open with nothing pending', () => {
    expect(resolvePanelView({ hasLine: true, hasStation: true, changesOpen: true, pendingCount: 0 })).toBe('station')
  })
})

describe('backAction', () => {
  it('returns from each view to the one before it', () => {
    expect(backAction('changes')).toBe('close-changes')
    expect(backAction('station')).toBe('close-station')
    expect(backAction('line')).toBe('close-line')
  })

  it('has no back action on the lines list', () => {
    expect(backAction('lines')).toBeNull()
  })
})
