// XML bodies for the OSM API 0.6 write calls: the changeset and the modified objects.
import type { OsmElement } from './model'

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

/** An object to write: its content, the version fetched just before the upload, and the changeset. */
export type ElementBody = OsmElement & { version: number; changeset: number }

function elementXml(element: ElementBody): string[] {
  const head = `    <${element.type} id="${element.id}" version="${element.version}" changeset="${element.changeset}"`
  const tags = tagLines(element.tags, '      ')
  if (element.type === 'node') {
    return tags.length === 0 ? [`${head} lat="${element.lat}" lon="${element.lon}"/>`] : [`${head} lat="${element.lat}" lon="${element.lon}">`, ...tags, '    </node>']
  }
  const children =
    element.type === 'way'
      ? element.nodes.map((ref) => `      <nd ref="${ref}"/>`)
      : element.members.map((member) => `      <member type="${escapeXml(member.type)}" ref="${member.ref}" role="${escapeXml(member.role)}"/>`)
  return [`${head}>`, ...children, ...tags, `    </${element.type}>`]
}

/** The body of POST /api/0.6/changeset/{id}/upload: every object is modified, written whole (members, nodes and position included). */
export function osmChangeXml(elements: ElementBody[], generator: string): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<osmChange version="0.6" generator="${escapeXml(generator)}">`,
    '  <modify>',
    ...elements.flatMap(elementXml),
    '  </modify>',
    '</osmChange>',
  ].join('\n')
}
