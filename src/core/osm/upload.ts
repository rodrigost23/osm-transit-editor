// Uploads a tag change to one relation: opens a changeset, checks the relation is unchanged, writes it, and always closes the changeset.
import { tagsEqual } from './tags'
import { changesetXml, osmChangeXml, type RelationBody, type RelationMember } from './xml'

/** A failed call to the OSM API. The message is safe to show; the token is never part of it. */
export class OsmWriteError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** The relation changed on the server since the editor loaded it. Nothing was written. */
/** The copies that disagree for one relation: the base the edit started from, the user's tags, and the server's tags now. */
export interface ConflictDetails {
  relationId: number
  base: Record<string, string>
  mine: Record<string, string>
  server: Record<string, string>
}

export class ConflictError extends OsmWriteError {
  readonly details?: ConflictDetails

  constructor(message: string, details?: ConflictDetails) {
    super(409, message)
    this.details = details
  }
}

export interface CurrentRelation {
  id: number
  version: number
  tags: Record<string, string>
  members: RelationMember[]
}

export interface RelationEdit {
  relationId: number
  /** The tags the editor started from. The upload is refused if the server has other tags now. */
  baseTags: Record<string, string>
  /** The full tag set to save. */
  tags: Record<string, string>
}

export interface UploadRequest {
  edits: RelationEdit[]
  comment: string
  source: string
  /** Sent as the changeset's created_by tag, for example "OSM Transit Editor/0.1.0". */
  createdBy: string
  /** The address of the app, sent as the changeset's host tag. */
  host: string
}

export interface UploadResult {
  changesetId: number
  /** The new version of each relation that was saved. */
  versions: Record<number, number>
  /** True when the change was saved but the changeset could not be closed. It closes on its own later. */
  closeFailed: boolean
}

export type Fetcher = typeof fetch

function messageFor(status: number, body: string): string {
  if (status === 401) return 'Your OpenStreetMap login expired. Your edits are still here. Log in again (top right), then upload.'
  if (status === 403) return 'OpenStreetMap does not allow this account to make the change (HTTP 403).'
  if (status === 409) return 'The route changed on OpenStreetMap after it was loaded. Nothing was saved.'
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

/** The relation as it is on the server now, with its version and members. */
export async function fetchCurrentRelation(apiUrl: string, token: string, id: number, fetchImpl: Fetcher = fetch): Promise<CurrentRelation> {
  const text = await request(fetchImpl, token, 'GET', new URL(`/api/0.6/relation/${id}.json`, apiUrl).href)
  const json = JSON.parse(text) as {
    elements?: { type?: string; id?: number; version?: number; tags?: Record<string, string>; members?: { type: string; ref: number; role?: string }[] }[]
  }
  const element = json.elements?.find((candidate) => candidate.type === 'relation' && candidate.id === id)
  if (!element || typeof element.version !== 'number') throw new OsmWriteError(0, `Relation ${id} was not in the response.`)
  return {
    id,
    version: element.version,
    tags: element.tags ?? {},
    members: (element.members ?? []).map((member) => ({ type: member.type, ref: member.ref, role: member.role ?? '' })),
  }
}

/** Opens a changeset with the given tags and returns its id. */
export async function createChangeset(apiUrl: string, token: string, tags: Record<string, string>, fetchImpl: Fetcher = fetch): Promise<number> {
  const text = await request(fetchImpl, token, 'PUT', new URL('/api/0.6/changeset/create', apiUrl).href, changesetXml(tags))
  const id = Number(text.trim())
  if (!Number.isInteger(id) || id <= 0) throw new OsmWriteError(0, 'OpenStreetMap did not return a changeset id.')
  return id
}

/** Uploads all the changes of a changeset at once, so either every relation is saved or none. Returns the new versions. */
export async function uploadChanges(
  apiUrl: string,
  token: string,
  changesetId: number,
  relations: RelationBody[],
  createdBy: string,
  fetchImpl: Fetcher = fetch,
): Promise<Record<number, number>> {
  const url = new URL(`/api/0.6/changeset/${changesetId}/upload`, apiUrl).href
  const text = await request(fetchImpl, token, 'POST', url, osmChangeXml(relations, createdBy))
  const versions: Record<number, number> = {}
  for (const element of text.matchAll(/<relation\s[^>]*>/g)) {
    const id = Number(/old_id="(\d+)"/.exec(element[0])?.[1])
    const version = Number(/new_version="(\d+)"/.exec(element[0])?.[1])
    if (Number.isInteger(id) && Number.isInteger(version)) versions[id] = version
  }
  for (const relation of relations) {
    if (versions[relation.id] === undefined) throw new OsmWriteError(0, `OpenStreetMap did not confirm relation ${relation.id}.`)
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
 * Saves the tag changes of one or more relations in one changeset. Nothing is sent before the caller asks for it.
 * The changeset is always closed, including after an error. A relation that changed since the editor loaded it
 * is not written (ConflictError), and then none of the relations is.
 */
export async function uploadRelationEdits(apiUrl: string, token: string, request: UploadRequest, fetchImpl: Fetcher = fetch): Promise<UploadResult> {
  const changesetId = await createChangeset(apiUrl, token, changesetTags(request.comment, request.source, request.createdBy, request.host), fetchImpl)
  let versions: Record<number, number>
  try {
    const bodies: RelationBody[] = []
    for (const edit of request.edits) {
      const current = await fetchCurrentRelation(apiUrl, token, edit.relationId, fetchImpl)
      if (!tagsEqual(current.tags, edit.baseTags)) {
        throw new ConflictError(`Relation ${edit.relationId} changed on OpenStreetMap after it was loaded. Nothing was saved.`, {
          relationId: edit.relationId,
          base: edit.baseTags,
          mine: edit.tags,
          server: current.tags,
        })
      }
      bodies.push({ id: edit.relationId, version: current.version, changeset: changesetId, members: current.members, tags: edit.tags })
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
  return { changesetId, versions, closeFailed }
}

/** Pages that show a changeset, for checking it and reverting it. Only the OSM page is known to be reachable from here. */
export function changesetLinks(id: number): { label: string; url: string }[] {
  return [
    { label: 'Changeset on OpenStreetMap', url: `https://www.openstreetmap.org/changeset/${id}` },
    { label: 'OSMCha (check and revert)', url: `https://osmcha.org/changesets/${id}` },
    { label: 'Achavi (changeset map)', url: `https://overpass-api.de/achavi/?changeset=${id}` },
  ]
}
