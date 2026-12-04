// Uploads changes to OSM objects: opens a changeset, puts each change on top of the server's current copy, writes
// them all at once, and always closes the changeset.
import { rebase, type Field } from './changes'
import { getElement, keyOf, refKey, type OsmElement, type OsmRef, type RefKey } from './model'
import { parseOsmJson } from './osm-json'
import { changesetXml, osmChangeXml, type ElementBody } from './xml'

/** A failed call to the OSM API. The message is safe to show; the token is never part of it. */
export class OsmWriteError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The copies that disagree for one object: the base the edit started from, the user's copy, and the server's copy now. */
export interface ConflictDetails {
  key: RefKey
  base: OsmElement
  mine: OsmElement
  server: OsmElement
  /** The fields that changed on both sides. */
  fields: Field[]
}

/** An object changed on the server since the editor loaded it, in a field the user changed too. Nothing was written. */
export class ConflictError extends OsmWriteError {
  readonly details?: ConflictDetails

  constructor(message: string, details?: ConflictDetails) {
    super(409, message)
    this.details = details
  }
}

/** One object to save: the copy the edit started from, and the edited copy. */
export interface ElementEdit {
  base: OsmElement
  element: OsmElement
}

export interface UploadRequest {
  edits: ElementEdit[]
  comment: string
  source: string
  /** Sent as the changeset's created_by tag, for example "OSM Transit Editor/0.1.0". */
  createdBy: string
  /** The address of the app, sent as the changeset's host tag. */
  host: string
}

export interface UploadResult {
  changesetId: number
  /** The new version of each object that was saved, by RefKey. */
  versions: Record<RefKey, number>
  /** The saved objects as they are on the server now, with their new versions. */
  saved: OsmElement[]
  /** True when the change was saved but the changeset could not be closed. It closes on its own later. */
  closeFailed: boolean
}

export type Fetcher = typeof fetch

function messageFor(status: number, body: string): string {
  if (status === 401) return 'Your OpenStreetMap login expired. Your edits are still here. Log in again (top right), then upload.'
  if (status === 403) return 'OpenStreetMap does not allow this account to make the change (HTTP 403).'
  if (status === 409) return 'The data changed on OpenStreetMap after it was loaded. Nothing was saved.'
  const detail = body.replace(/\s+/g, ' ').trim().slice(0, 200)
  return `OpenStreetMap rejected the request (HTTP ${status})${detail ? `: ${detail}` : '.'}`
}

async function request(fetchImpl: Fetcher, token: string, method: string, url: string, body?: string): Promise<string> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` }
  if (body !== undefined) headers['Content-Type'] = 'text/xml; charset=utf-8'
  const response = await fetchImpl(url, { method, headers, body })
  const text = await response.text()
  if (response.status === 409) throw new ConflictError(messageFor(409, text))
  if (!response.ok) throw new OsmWriteError(response.status, messageFor(response.status, text))
  return text
}

const TYPE_NAME: Record<OsmRef['type'], string> = { node: 'Node', way: 'Way', relation: 'Relation' }

/** The object as it is on the server now, with its version. */
export async function fetchCurrent(apiUrl: string, token: string, ref: OsmRef, fetchImpl: Fetcher = fetch): Promise<OsmElement & { version: number }> {
  const text = await request(fetchImpl, token, 'GET', new URL(`/api/0.6/${ref.type}/${ref.id}.json`, apiUrl).href)
  const element = getElement(parseOsmJson(text), ref.type, ref.id)
  if (!element || typeof element.version !== 'number') throw new OsmWriteError(0, `${TYPE_NAME[ref.type]} ${ref.id} was not in the response.`)
  return element as OsmElement & { version: number }
}

/** Opens a changeset with the given tags and returns its id. */
export async function createChangeset(apiUrl: string, token: string, tags: Record<string, string>, fetchImpl: Fetcher = fetch): Promise<number> {
  const text = await request(fetchImpl, token, 'PUT', new URL('/api/0.6/changeset/create', apiUrl).href, changesetXml(tags))
  const id = Number(text.trim())
  if (!Number.isInteger(id) || id <= 0) throw new OsmWriteError(0, 'OpenStreetMap did not return a changeset id.')
  return id
}

/** Uploads all the changes of a changeset at once, so either every object is saved or none. Returns the new versions by RefKey. */
export async function uploadChanges(apiUrl: string, token: string, changesetId: number, elements: ElementBody[], createdBy: string, fetchImpl: Fetcher = fetch): Promise<Record<RefKey, number>> {
  const url = new URL(`/api/0.6/changeset/${changesetId}/upload`, apiUrl).href
  const text = await request(fetchImpl, token, 'POST', url, osmChangeXml(elements, createdBy))
  const versions: Record<RefKey, number> = {}
  for (const element of text.matchAll(/<(node|way|relation)\s[^>]*>/g)) {
    const id = Number(/old_id="(-?\d+)"/.exec(element[0])?.[1])
    const version = Number(/new_version="(\d+)"/.exec(element[0])?.[1])
    if (Number.isInteger(id) && Number.isInteger(version)) versions[refKey(element[1] as OsmRef['type'], id)] = version
  }
  for (const element of elements) {
    if (versions[keyOf(element)] === undefined) throw new OsmWriteError(0, `OpenStreetMap did not confirm ${element.type} ${element.id}.`)
  }
  return versions
}

export async function closeChangeset(apiUrl: string, token: string, id: number, fetchImpl: Fetcher = fetch): Promise<void> {
  await request(fetchImpl, token, 'PUT', new URL(`/api/0.6/changeset/${id}/close`, apiUrl).href)
}

/** The tags of every changeset: the comment, the optional source, created_by and the app's address as host. */
export function changesetTags(comment: string, source: string, createdBy: string, host: string): Record<string, string> {
  const tags: Record<string, string> = { comment: comment.trim(), created_by: createdBy }
  if (host !== '') tags.host = host
  if (source.trim() !== '') tags.source = source.trim()
  return tags
}

/**
 * Saves the changes to one or more objects in one changeset. Nothing is sent before the caller asks for it.
 * Each change is put on top of the server's current copy, so fields the user did not change keep the server's
 * values. An object whose changed fields also changed on the server is not written (ConflictError), and then none
 * of the objects is. The changeset is always closed, including after an error.
 */
export async function uploadEdits(apiUrl: string, token: string, request: UploadRequest, fetchImpl: Fetcher = fetch): Promise<UploadResult> {
  const changesetId = await createChangeset(apiUrl, token, changesetTags(request.comment, request.source, request.createdBy, request.host), fetchImpl)
  let versions: Record<RefKey, number>
  const bodies: ElementBody[] = []
  try {
    for (const edit of request.edits) {
      const current = await fetchCurrent(apiUrl, token, edit.base, fetchImpl)
      const { element, conflicts } = rebase(edit.base, edit.element, current)
      if (conflicts.length > 0) {
        const what = `${TYPE_NAME[current.type]} ${current.id}`
        throw new ConflictError(`${what} changed on OpenStreetMap after it was loaded. Nothing was saved.`, {
          key: keyOf(current),
          base: edit.base,
          mine: edit.element,
          server: current,
          fields: conflicts,
        })
      }
      bodies.push({ ...element, version: current.version, changeset: changesetId })
    }
    versions = await uploadChanges(apiUrl, token, changesetId, bodies, request.createdBy, fetchImpl)
  } catch (failure) {
    await closeChangeset(apiUrl, token, changesetId, fetchImpl).catch(() => undefined)
    throw failure
  }
  const closeFailed = await closeChangeset(apiUrl, token, changesetId, fetchImpl).then(
    () => false,
    () => true,
  )
  const saved = bodies.map(({ changeset: _changeset, ...element }) => ({ ...element, version: versions[keyOf(element)] }) as OsmElement)
  return { changesetId, versions, saved, closeFailed }
}

/** Pages that show a changeset, for checking it and reverting it. Only the OSM page is known to be reachable from here. */
export function changesetLinks(id: number): { label: string; url: string }[] {
  return [
    { label: 'Changeset on OpenStreetMap', url: `https://www.openstreetmap.org/changeset/${id}` },
    { label: 'OSMCha (check and revert)', url: `https://osmcha.org/changesets/${id}` },
    { label: 'Achavi (changeset map)', url: `https://overpass-api.de/achavi/?changeset=${id}` },
  ]
}
