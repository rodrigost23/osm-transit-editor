// XML bodies for the OSM API 0.6 write calls: the changeset and the modified relation.

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    .replace(/\n/g, '&#10;')
    .replace(/\r/g, '&#13;')
    .replace(/\t/g, '&#9;')
}

function tagLines(tags: Record<string, string>, indent: string): string[] {
  return Object.keys(tags)
    .sort()
    .map((key) => `${indent}<tag k="${escapeXml(key)}" v="${escapeXml(tags[key])}"/>`)
}

/** The body of PUT /api/0.6/changeset/create. */
export function changesetXml(tags: Record<string, string>): string {
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6">', '  <changeset>', ...tagLines(tags, '    '), '  </changeset>', '</osm>'].join('\n')
}

export interface RelationMember {
  type: string
  ref: number
  role: string
}

export interface RelationBody {
  id: number
  /** The version fetched just before the upload. */
  version: number
  changeset: number
  /** Members exactly as fetched, in their order. */
  members: RelationMember[]
  tags: Record<string, string>
}

/** The body of PUT /api/0.6/relation/{id}. Members are written back unchanged. */
export function relationXml(relation: RelationBody, generator: string): string {
  const members = relation.members.map(
    (member) => `    <member type="${escapeXml(member.type)}" ref="${member.ref}" role="${escapeXml(member.role)}"/>`,
  )
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<osm version="0.6" generator="${escapeXml(generator)}">`,
    `  <relation id="${relation.id}" version="${relation.version}" changeset="${relation.changeset}">`,
    ...members,
    ...tagLines(relation.tags, '    '),
    '  </relation>',
    '</osm>',
  ].join('\n')
}
