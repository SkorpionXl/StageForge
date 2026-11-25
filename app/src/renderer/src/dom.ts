// Tiny DOM helpers (no framework).

/** Element by id, with a type check instead of a blind cast. */
export function byId<T extends HTMLElement>(id: string, type: abstract new (...args: never[]) => T): T {
  const el = document.getElementById(id)
  if (!(el instanceof type)) throw new Error(`#${id} is missing or not a ${type.name}`)
  return el
}

interface Props {
  className?: string
  text?: string
  title?: string
}

/** Creates an element; text goes in as textContent (never as HTML). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  children: (Node | string)[] = []
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props.className) el.className = props.className
  if (props.text !== undefined) el.textContent = props.text
  if (props.title) el.title = props.title
  el.append(...children)
  return el
}

/** Text with blank lines as separate paragraphs. */
export function paragraphs(text: string): HTMLParagraphElement[] {
  return text.split(/\n\n+/).map((p) => h('p', { text: p }))
}
