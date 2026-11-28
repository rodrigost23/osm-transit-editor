// Place search with Nominatim. Only runs when the user submits the search, never while typing.

export interface Place {
  lat: number
  lon: number
  name: string
}

interface NominatimResult {
  lat: string
  lon: string
  display_name: string
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>

/** Up to `limit` places matching the text, best match first. Empty when nothing matches. */
export async function searchPlaces(
  query: string,
  apiUrl: string,
  fetchFn: Fetch = (url, init) => fetch(url, init),
  limit = 5,
): Promise<Place[]> {
  // A plain GET with no custom headers, so the browser needs no CORS preflight.
  const response = await fetchFn(`${apiUrl}/search?format=json&limit=${limit}&q=${encodeURIComponent(query)}`)
  if (!response.ok) throw new Error(`Place search failed: HTTP ${response.status}`)
  const results = (await response.json()) as NominatimResult[]
  const places: Place[] = []
  for (const result of results) {
    const lat = Number(result.lat)
    const lon = Number(result.lon)
    if (Number.isFinite(lat) && Number.isFinite(lon)) places.push({ lat, lon, name: result.display_name })
  }
  return places
}
