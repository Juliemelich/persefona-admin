import { Editor, type AnyExtension } from '@tiptap/core'
import Heading from '@tiptap/extension-heading'
import { afterEach, describe, expect, it } from 'vitest'
import { create_list_editor, create_list_extensions } from './list-editor'
import { create_article_extensions } from './article-editor'
import { find_html_violations, get_contract_report, type HtmlContract } from './contract-report'

// The API side of the contract, from persefona-api `richtext.SanitizeListHTML`: these elements,
// `href` only on `a`, and only these URL schemes. This is the API allowlist, not a copy of the
// editor configuration - the editor side is read from the real editor below.
const LIST_CONTRACT: HtmlContract = {
  elements: ['a', 'br', 'em', 'li', 'ol', 'p', 'strong', 'ul'],
  attributes: { a: ['href'] },
  url_schemes: ['http:', 'https:', 'mailto:'],
  // Added by ListItem, reviewed in `article-editor.svelte.spec.ts`: no schema and no HTML.
  reviewed_plain_extensions: ['listItemBranchingDeleteKeymap'],
}

let editors: Editor[] = []

function make_editor(content = '', extensions?: AnyExtension[]) {
  const editor = extensions
    ? new Editor({ extensions, content })
    : create_list_editor({ element: null, content })
  editors.push(editor)
  return editor
}

afterEach(() => {
  for (const editor of editors) {
    editor.destroy()
  }
  editors = []
})

function expect_html_within_contract(html: string) {
  expect(find_html_violations(html, LIST_CONTRACT), html).toEqual([])
}

describe('text with lists editor content contract', () => {
  it('enables exactly the schema the API allowlist accepts', () => {
    const report = get_contract_report(make_editor(), LIST_CONTRACT)
    const summary = JSON.stringify(report, null, 2)

    expect(report.violations, summary).toEqual([])
    expect(report.rendered_elements, summary).toEqual([...LIST_CONTRACT.elements].sort())
    expect(report.plain_extensions, summary).toEqual(['listItemBranchingDeleteKeymap'])
  })

  it('renders links with nothing but href', () => {
    const report = get_contract_report(make_editor(), LIST_CONTRACT)

    expect(report.marks.link?.attributes).toEqual(['href'])
  })

  it('has no headings or quotes', () => {
    const editor = make_editor('<p>a</p>')
    const names = editor.extensionManager.extensions.map((extension) => extension.name)

    for (const name of ['heading', 'blockquote']) {
      expect(names).not.toContain(name)
    }
  })

  it('serializes every allowed format as exactly the allowed HTML', () => {
    const html =
      '<p>Text <strong>tučně</strong> a <em>kurzívou</em>,<br>nový řádek ' +
      'a <a href="https://example.com/">odkaz</a>.</p>' +
      '<p><a href="mailto:info@example.com">e-mail</a> a <a href="http://example.com/">http</a></p>'
    const editor = make_editor(html)

    expect(editor.getHTML()).toBe(html)
    expect_html_within_contract(editor.getHTML())
  })

  it('keeps lists, nested ones included, and brings the stored `li` into its own form', () => {
    const editor = make_editor('<ul><li>a<ol start="3"><li>b</li></ol></li></ul>')
    expect(editor.getHTML()).toBe('<ul><li><p>a</p><ol><li><p>b</p></li></ol></li></ul>')
    expect_html_within_contract(editor.getHTML())
  })

  it('produces each format through its editor command', () => {
    const editor = make_editor('<p>a</p>')

    editor.chain().selectAll().toggleBold().toggleItalic().run()
    expect(editor.getHTML()).toBe('<p><strong><em>a</em></strong></p>')

    editor.chain().setContent('<p>a</p>').setTextSelection(1).toggleBulletList().run()
    expect(editor.getHTML()).toBe('<ul><li><p>a</p></li></ul>')

    editor.chain().setContent('<p>a</p>').setTextSelection(1).toggleOrderedList().run()
    expect(editor.getHTML()).toBe('<ol><li><p>a</p></li></ol>')

    editor.chain().setContent('<p>ab</p>').setTextSelection(2).setHardBreak().run()
    expect(editor.getHTML()).toBe('<p>a<br>b</p>')

    editor
      .chain()
      .setContent('<p>a</p>')
      .setTextSelection({ from: 1, to: 2 })
      .setLink({ href: 'https://example.com/' })
      .run()
    expect(editor.getHTML()).toBe('<p><a href="https://example.com/">a</a></p>')
  })

  it.each([
    'javascript:alert(1)',
    'tel:+420123456789',
    '/vyrocni-zpravy',
    '#kotva',
    '//example.com/',
    'example.com',
  ])('drops a link to %s', (href) => {
    const editor = make_editor(`<p><a href="${href}">odkaz</a></p>`)
    expect(editor.getHTML()).toBe('<p>odkaz</p>')

    editor.chain().setContent('<p>a</p>').setTextSelection({ from: 1, to: 2 }).run()
    expect(editor.commands.setLink({ href })).toBe(false)
  })

  it('turns pasted headings and quotes into paragraphs and keeps lists', () => {
    const editor = make_editor(
      '<h2 class="x">Nadpis</h2>' +
        '<ul><li>první</li><li>druhá</li></ul>' +
        '<ol start="3"><li>číslo</li></ol>' +
        '<blockquote><p>citace</p></blockquote>' +
        '<p style="text-align: center"><u>podtržené</u> <b>tučné</b> <i>kurzíva</i> ' +
        '<a href="https://example.com/" target="_blank" rel="noopener">odkaz</a></p>' +
        '<img src="https://example.com/a.png" alt="obrázek"><script>alert(1)</script>'
    )
    const html = editor.getHTML()

    expect_html_within_contract(html)
    expect(html).toBe(
      '<p>Nadpis</p>' +
        '<ul><li><p>první</p></li><li><p>druhá</p></li></ul>' +
        '<ol><li><p>číslo</p></li></ol>' +
        '<p>citace</p>' +
        '<p>podtržené <strong>tučné</strong> <em>kurzíva</em> ' +
        '<a href="https://example.com/">odkaz</a></p>'
    )
  })

  it('accepts only HTML the article profile accepts too', () => {
    const article_elements = get_contract_report(
      make_editor('', create_article_extensions()),
      LIST_CONTRACT
    ).rendered_elements

    for (const tag of LIST_CONTRACT.elements) {
      expect(article_elements).toContain(tag)
    }
  })
})

describe('text with lists content contract check', () => {
  it.each([['heading', [Heading.configure({ levels: [2] })], 'node "heading" renders <h2>']])(
    'reports an added %s extension',
    (_, added, violation) => {
      const editor = make_editor('', [...create_list_extensions(), ...added])

      expect(get_contract_report(editor, LIST_CONTRACT).violations.join('\n')).toContain(violation)
    }
  )

  it('reports an allowed element the editor can no longer produce', () => {
    const editor = make_editor(
      '',
      create_list_extensions().filter((extension) => extension.name !== 'hardBreak')
    )

    expect(get_contract_report(editor, LIST_CONTRACT).violations).toContain(
      'the API allows <br>, but the editor cannot produce it'
    )
  })
})
