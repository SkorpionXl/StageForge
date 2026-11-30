// Minimal XML tree on top of fast-xml-parser (works in Node and in the browser, no DOM).
// Children keep their document order, which the GDTF geometry tree needs.

import { XMLParser } from 'fast-xml-parser'

export interface XmlNode {
  tag: string
  attrs: Record<string, string>
  children: XmlNode[]
}

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseAttributeValue: false,
  trimValues: true
})

function convert(list: unknown): XmlNode[] {
  if (!Array.isArray(list)) return []
  const out: XmlNode[] = []
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null) continue
    const rec = entry as Record<string, unknown>
    const rawAttrs = (rec[':@'] ?? {}) as Record<string, unknown>
    const attrs: Record<string, string> = {}
    for (const [k, v] of Object.entries(rawAttrs)) attrs[k] = String(v)
    for (const key of Object.keys(rec)) {
      if (key === ':@' || key === '#text' || key.startsWith('?')) continue
      out.push({ tag: key, attrs, children: convert(rec[key]) })
    }
  }
  return out
}

/** Top-level nodes of an XML document (the declaration is skipped). */
export function parseXml(text: string): XmlNode[] {
  return convert(parser.parse(text))
}

export const child = (n: XmlNode | undefined, tag: string): XmlNode | undefined => n?.children.find((c) => c.tag === tag)

export const childrenOf = (n: XmlNode | undefined, tag: string): XmlNode[] =>
  n ? n.children.filter((c) => c.tag === tag) : []

/** Follows a path of tag names, e.g. at(ft, 'PhysicalDescriptions', 'Properties', 'Weight'). */
export function at(n: XmlNode | undefined, ...tags: string[]): XmlNode | undefined {
  let cur = n
  for (const tag of tags) cur = child(cur, tag)
  return cur
}
