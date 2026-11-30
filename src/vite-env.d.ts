/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OSM_API_URL: string
  readonly VITE_NOMINATIM_URL: string
  /** Comma-separated Overpass mirrors, in order of preference. */
  readonly VITE_OVERPASS_URLS: string
  readonly VITE_OSM_WEB_URL: string
  /** The version in package.json. */
  readonly VITE_APP_VERSION: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
