import { describe, expect, it } from 'vitest'
import { viewToReturnTo } from '@/core/map/return-view'

const opened = { lat: -22.9, lon: -43.2, zoom: 12 }
const elsewhere = { lat: 10, lon: 20, zoom: 5 }

describe('view to return to when a line is closed', () => {
  it('saves the view from when the line was opened', () => {
    expect(viewToReturnTo(null, opened)).toEqual(opened)
  })

  it('keeps the first saved view when another line is opened', () => {
    expect(viewToReturnTo(opened, elsewhere)).toEqual(opened)
  })

  it('saves nothing when there is no current view and none was saved', () => {
    expect(viewToReturnTo(null, null)).toBeNull()
  })
})
