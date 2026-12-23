import { Editor, Extension, extensions as core_extensions, getHTMLFromFragment } from '@tiptap/core'

// Checks a real TipTap editor against one profile of the API's HTML allowlist. Used by the editor
// spec tests only; the editors themselves never import it.

// The API side of one profile: these elements, these attributes per element, these URL schemes on
// `a[href]`, and the plain (schema-less) extensions beyond TipTap's core ones that have been reviewed
// against the profile.
export type HtmlContract = {
  elements: string[]
  attributes: Record<string, string[]>
  url_schemes: string[]
  reviewed_plain_extensions: string[]
}

export type RenderedElement = { tag: string; attributes: string[] }

export type ContractReport = {
  nodes: Record<string, { attributes: string[]; renders: RenderedElement[] }>
  marks: Record<string, { attributes: string[]; renders: RenderedElement[] }>
  plain_extensions: string[]
  rendered_elements: string[]
  violations: string[]
}

export function read_elements(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  return [...template.content.querySelectorAll('*')].map((element): RenderedElement => ({
    tag: element.tagName.toLowerCase(),
    attributes: element.getAttributeNames().sort(),
  }))
}

// Values that differ from the attribute's default, so an attribute that renders only when set
// still shows up. Numbers are tried over a range, which covers every heading level and list start.
function probe_values(default_value: unknown): unknown[] {
  if (typeof default_value === 'number') {
    return Array.from({ length: 10 }, (_, value) => value)
  }
  if (typeof default_value === 'boolean') {
    return [!default_value]
  }
  return ['probe']
}

function attribute_variants(attribute_specs: Record<string, { default?: unknown }> | undefined) {
  const variants: Record<string, unknown>[] = [{}]
  for (const [name, spec] of Object.entries(attribute_specs ?? {})) {
    for (const value of probe_values(spec.default)) {
      variants.push({ [name]: value })
    }
  }
  return variants
}

// Renders every node and mark type of the schema, once with default attributes and once per
// attribute set to a non-default value, through TipTap's own HTML serializer.
function render_type(schema: Editor['schema'], kind: 'node' | 'mark', name: string) {
  const renders: RenderedElement[] = []
  const doc_type = schema.nodes.doc
  const spec =
    kind === 'node' ? schema.nodes[name].spec.attrs : (schema.marks[name].spec.attrs ?? {})

  for (const attrs of attribute_variants(spec as Record<string, { default?: unknown }>)) {
    const child =
      kind === 'node'
        ? schema.nodes[name].create(attrs)
        : schema.text('x', [schema.marks[name].create(attrs)])
    // `create` does not check content, so any type can be serialized on its own.
    const html = getHTMLFromFragment(doc_type.create(null, child).content, schema)
    renders.push(...read_elements(html))
  }

  return renders
}

export function get_contract_report(editor: Editor, contract: HtmlContract): ContractReport {
  const { schema } = editor
  const violations: string[] = []
  const report: ContractReport = {
    nodes: {},
    marks: {},
    plain_extensions: [],
    rendered_elements: [],
    violations,
  }
  const rendered = new Set<string>()

  function check(kind: 'node' | 'mark', name: string, renders: RenderedElement[]) {
    for (const { tag, attributes } of renders) {
      rendered.add(tag)
      if (!contract.elements.includes(tag)) {
        violations.push(`${kind} "${name}" renders <${tag}>, which the API strips`)
      }
      for (const attribute of attributes) {
        if (!(contract.attributes[tag] ?? []).includes(attribute)) {
          violations.push(`${kind} "${name}" renders <${tag} ${attribute}>, which the API strips`)
        }
      }
    }
  }

  for (const name of Object.keys(schema.nodes)) {
    // The document and text nodes render no element of their own.
    if (name === 'doc' || name === 'text') {
      continue
    }
    const renders = render_type(schema, 'node', name)
    report.nodes[name] = { attributes: Object.keys(schema.nodes[name].spec.attrs ?? {}), renders }
    check('node', name, renders)
  }

  for (const name of Object.keys(schema.marks)) {
    const renders = render_type(schema, 'mark', name)
    report.marks[name] = { attributes: Object.keys(schema.marks[name].spec.attrs ?? {}), renders }
    check('mark', name, renders)
  }

  const core_names = Object.values(core_extensions).flatMap((extension) =>
    extension instanceof Extension ? [extension.name] : []
  )
  report.plain_extensions = editor.extensionManager.extensions
    .filter((extension) => extension.type === 'extension' && !core_names.includes(extension.name))
    .map((extension) => extension.name)
  for (const name of report.plain_extensions) {
    if (!contract.reviewed_plain_extensions.includes(name)) {
      violations.push(`extension "${name}" is not reviewed against the content contract`)
    }
  }

  report.rendered_elements = [...rendered].sort()
  for (const tag of contract.elements) {
    if (!rendered.has(tag)) {
      violations.push(`the API allows <${tag}>, but the editor cannot produce it`)
    }
  }

  return report
}

// What in `html` the API would strip under `contract`: elements, attributes and link schemes.
export function find_html_violations(html: string, contract: HtmlContract) {
  const violations: string[] = []
  for (const { tag, attributes } of read_elements(html)) {
    if (!contract.elements.includes(tag)) {
      violations.push(`<${tag}>`)
    }
    for (const attribute of attributes) {
      if (!(contract.attributes[tag] ?? []).includes(attribute)) {
        violations.push(`<${tag} ${attribute}>`)
      }
    }
  }

  const template = document.createElement('template')
  template.innerHTML = html
  for (const link of template.content.querySelectorAll('a')) {
    const protocol = new URL(link.getAttribute('href')!).protocol
    if (!contract.url_schemes.includes(protocol)) {
      violations.push(`<a href="${protocol}">`)
    }
  }

  return violations
}
