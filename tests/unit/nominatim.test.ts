import { describe, expect, it, vi } from 'vitest'
import { searchPlaces } from '@/core/data/nominatim'

describe('searchPlaces', () => {
  it('returns the matches as numbers, with their names, in order', async () => {
    const fetchFn = vi.fn(async () =>
      new Response(
        JSON.stringify([
          { lat: '-22.9068', lon: '-43.1729', display_name: 'Rio de Janeiro, Brasil' },
          { lat: '-22.5', lon: '-43.0', display_name: 'Petrópolis, Brasil' },
        ]),
        { status: 200 },
      ),
    )
    const places = await searchPlaces('Rio de Janeiro', 'https://nominatim.test', fetchFn)
    expect(places).toEqual([
      { lat: -22.9068, lon: -43.1729, name: 'Rio de Janeiro, Brasil' },
      { lat: -22.5, lon: -43.0, name: 'Petrópolis, Brasil' },
    ])
    expect(String((fetchFn.mock.calls[0] as unknown as [string])[0])).toBe(
      'https://nominatim.test/search?format=json&limit=5&q=Rio%20de%20Janeiro',
    )
  })

  it('skips matches whose coordinates are not numbers', async () => {
    const mixed = async () =>
      new Response('[{"lat":"x","lon":"1","display_name":"?"},{"lat":"1","lon":"2","display_name":"Ok"}]', { status: 200 })
    expect(await searchPlaces('x', 'https://n.test', mixed)).toEqual([{ lat: 1, lon: 2, name: 'Ok' }])
  })

  it('returns an empty list when nothing matches', async () => {
    const none = async () => new Response('[]', { status: 200 })
    expect(await searchPlaces('x', 'https://n.test', none)).toEqual([])
  })

  it('throws with the HTTP status when the service refuses', async () => {
    const refused = async () => new Response('busy', { status: 429 })
    await expect(searchPlaces('x', 'https://n.test', refused)).rejects.toThrow('HTTP 429')
  })
})
