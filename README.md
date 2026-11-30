# OSM Transit Editor

A web editor for OpenStreetMap public transport (PTv2) relations, starting with subways. It runs entirely in the browser, with no server of its own, and is published on GitHub Pages.

> Provisional name. Nothing is written to OSM yet; the editor is read-only.

## Running locally

Requires Node 24 (LTS) or newer.

```sh
npm install
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run dev` | development server |
| `npm run build` | type-checks and builds `dist/` |
| `npm run preview` | serves the build locally |
| `npm run typecheck` | strict TypeScript |
| `npm run lint` | oxlint |
| `npm test` | Vitest tests |
| `npm run test:coverage` | tests with coverage of `src/core` (85% lines and branches) |

## Configuration

Copy `.env.example` to `.env` to change the base path or the OSM API and Nominatim endpoints. The Content Security Policy only allows the endpoints configured there, so changing one means rebuilding.

## Structure

- `src/core`: plain TypeScript (data, model, rules). It must not import React; the linter enforces this.
- `src/ui`: React components and the map (MapLibre GL).
- `src/app`: app entry point and routing.
- `tests/unit`: unit tests for `src/core`.

## Logging in

The chip at the top right shows whether you are logged in to OpenStreetMap. Log in sends you to openstreetmap.org with OAuth 2.0 (authorization code with PKCE, no client secret) and asks for the `read_prefs` and `write_api` scopes. The access token stays in this browser's local storage until you log out or OpenStreetMap refuses it.

The redirect returns to `oauth-callback.html` next to the app, so the OAuth application must list that URL. For a deployment at `https://<user>.github.io/<repository>/` that is `https://<user>.github.io/<repository>/oauth-callback.html`. For local development it is `http://localhost:5173/oauth-callback.html`, and the two must match exactly.

## Deployment

Every push to `main` runs CI (`.github/workflows/ci.yml`) and deploys to GitHub Pages (`.github/workflows/deploy.yml`). In the repository settings, set **Pages > Source** to **GitHub Actions**.

## Privacy

The text you search for is sent to Nominatim. The visible map area is sent to the OpenStreetMap API as tile requests. Map tiles come from OpenFreeMap. There is no telemetry.

## Data loading

Subway routes come from the OpenStreetMap API, in JSON. The six tiles nearest the middle of the view are split into quarters, and the quarters nearest the middle are requested first, so the map fills in as they arrive. Each route found is then loaded in full with `relation/{id}/full.json`. At most two requests run at once. Requests that time out or fail with a network error are retried for up to a minute. A `429`, `503` or `509` pauses requests for 30 seconds, or for `Retry-After` when the browser exposes it.

Results are kept in memory and in IndexedDB for 24 hours. An older result is shown at once and refreshed in the background. Failed or partial results are never kept. If IndexedDB is unavailable, the map still works without it.

The amount of data per tile has not been measured yet.

## Data and license

Map data © OpenStreetMap contributors, available under the ODbL. Basemap by OpenFreeMap.

The code is released under the MIT license. See [LICENSE](LICENSE).
