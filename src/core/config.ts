// Constants and endpoints. Endpoint defaults are applied in vite.config.ts
// so the Content Security Policy and the app always agree on the origins.
export const config = {
  osmApiUrl: import.meta.env.VITE_OSM_API_URL,
  nominatimUrl: import.meta.env.VITE_NOMINATIM_URL,
  /** The OpenStreetMap website, which serves the OAuth login pages and the token endpoint. */
  osmWebUrl: import.meta.env.VITE_OSM_WEB_URL,
  /** OAuth client id of the production application. It is public: the app is a public client with no secret. */
  osmClientId: 'y9-pRJ4xyEfCE9W7X-U8aFCc2b0ONuGAfQoUK1BnASo',
  /** Name and version of the editor (the version comes from package.json), sent as created_by on every changeset. */
  editorName: 'OSM Transit Editor',
  editorVersion: import.meta.env.VITE_APP_VERSION,
  /** Scopes asked at login: read the user's preferences and upload changes (write is not used yet). */
  osmScopes: 'read_prefs write_api',
  /** Overpass mirrors, in order of preference. Used only when the OSM API cannot answer. */
  overpassUrls: import.meta.env.VITE_OVERPASS_URLS.split(',').map((url) => url.trim()).filter(Boolean),
  /** Minimum zoom to query lines. Matches the tile zoom used for the OSM map calls. */
  minLineZoom: 14,
  /** Below minLineZoom, lines come from the Overpass mirrors from this zoom on. Nothing is requested below it. */
  overpassLineZoom: 10,
  /** Lines already loaded stay visible down to this zoom. Below it they are hidden. */
  lineVisibleZoom: 10,
  /** Initial view: world map, without asking for geolocation. */
  initialView: { lat: 0, lon: 0, zoom: 1.5 },
} as const
