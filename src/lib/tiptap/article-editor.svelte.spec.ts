import { Editor, Extension, Mark, Node, type AnyExtension } from '@tiptap/core'
import Heading from '@tiptap/extension-heading'
import Link from '@tiptap/extension-link'
import { OrderedList } from '@tiptap/extension-list'
import { afterEach, describe, expect, it } from 'vitest'
import { create_article_editor, create_article_extensions } from './article-editor'
import { find_html_violations, get_contract_report, type HtmlContract } from './contract-report'

// The API side of the contract, from persefona-api `richtext.SanitizeArticleHTML`: these elements,
// `href` only on `a`, and only these URL schemes. This is the API allowlist, not a copy of the
// editor configuration - the editor side is read from the real editor below.
const API_ELEMENTS = ['a', 'blockquote', 'br', 'em', 'h2', 'h3', 'li', 'ol', 'p', 'strong', 'ul']

// Plain (schema-less) extensions beyond TipTap's core ones that have been reviewed against the
// contract. Adding another one to the editor fails the contract until it is reviewed here.
const REVIEWED_PLAIN_EXTENSIONS = [
  // Added by ListItem: Delete and Mod-Delete handling in nested lists, no schema and no HTML.
  'listItemBranchingDeleteKeymap',
]

const ARTICLE_CONTRACT: HtmlContract = {
  elements: API_ELEMENTS,
  attributes: { a: ['href'] },
  url_schemes: ['http:', 'https:', 'mailto:'],
  reviewed_plain_extensions: REVIEWED_PLAIN_EXTENSIONS,
}

let editors: Editor[] = []

function make_editor(content = '', extensions?: AnyExtension[]) {
  const editor = extensions
    ? new Editor({ extensions, content })
    : create_article_editor({ element: null, content })
  editors.push(editor)
  return editor
}

afterEach(() => {
  for (const editor of editors) {
    editor.destroy()
  }
  editors = []
})

function report_of(editor: Editor) {
  return get_contract_report(editor, ARTICLE_CONTRACT)
}

function expect_html_within_contract(html: string) {
  expect(find_html_violations(html, ARTICLE_CONTRACT), html).toEqual([])
}

describe('article editor content contract', () => {
  it('enables exactly the schema the API allowlist accepts', () => {
    const report = report_of(make_editor())
    const summary = JSON.stringify(report, null, 2)

    expect(report.violations, summary).toEqual([])
    expect(report.rendered_elements, summary).toEqual([...API_ELEMENTS].sort())
    expect(report.plain_extensions, summary).toEqual(REVIEWED_PLAIN_EXTENSIONS)
  })

  it('renders links with nothing but href', () => {
    const report = report_of(make_editor())

    expect(report.marks.link?.attributes).toEqual(['href'])
  })

  it('offers headings at levels 2 and 3 only', () => {
    const editor = make_editor('<p>x</p>')
    const heading = editor.extensionManager.extensions.find(
      (extension) => extension.name === 'heading'
    )

    expect(heading?.options.levels).toEqual([2, 3])
    expect(editor.can().setHeading({ level: 2 })).toBe(true)
    expect(editor.can().setHeading({ level: 3 })).toBe(true)
    expect(editor.can().setHeading({ level: 1 })).toBe(false)
    expect(editor.can().setHeading({ level: 4 })).toBe(false)

    editor.commands.setContent('<h1>a</h1><h2>b</h2><h3>c</h3><h4>d</h4><h5>e</h5><h6>f</h6>')
    expect(editor.getHTML()).toBe('<p>a</p><h2>b</h2><h3>c</h3><p>d</p><p>e</p><p>f</p>')
  })

  it('serializes every allowed format as exactly the allowed HTML', () => {
    const html =
      '<h2>Nadpis</h2>' +
      '<h3>Podnadpis</h3>' +
      '<p>Text <strong>tučně</strong> a <em>kurzívou</em>,<br>nový řádek ' +
      'a <a href="https://example.com/">odkaz</a>.</p>' +
      '<ul><li><p>Odrážka</p></li></ul>' +
      '<ol><li><p>První</p></li><li><p>Druhý</p></li></ol>' +
      '<blockquote><p>Citace</p></blockquote>' +
      '<p><a href="mailto:redakce@example.com">e-mail</a> a <a href="http://example.com/">http</a></p>'
    const editor = make_editor(html)

    expect(editor.getHTML()).toBe(html)
    expect_html_within_contract(editor.getHTML())
  })

  it('produces each format through its editor command', () => {
    const editor = make_editor('<p>a</p>')

    editor.chain().selectAll().toggleBold().toggleItalic().run()
    expect(editor.getHTML()).toBe('<p><strong><em>a</em></strong></p>')

    editor.chain().setContent('<p>a</p>').setTextSelection(1).setHeading({ level: 2 }).run()
    expect(editor.getHTML()).toBe('<h2>a</h2>')
    editor.chain().setHeading({ level: 3 }).run()
    expect(editor.getHTML()).toBe('<h3>a</h3>')

    editor.chain().setContent('<p>a</p>').setTextSelection(1).toggleBulletList().run()
    expect(editor.getHTML()).toBe('<ul><li><p>a</p></li></ul>')

    editor.chain().setContent('<p>a</p>').setTextSelection(1).toggleOrderedList().run()
    expect(editor.getHTML()).toBe('<ol><li><p>a</p></li></ol>')

    editor.chain().setContent('<p>a</p>').setTextSelection(1).toggleBlockquote().run()
    expect(editor.getHTML()).toBe('<blockquote><p>a</p></blockquote>')
    editor.chain().toggleBlockquote().run()
    expect(editor.getHTML()).toBe('<p>a</p>')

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

  it.each(['https://example.com/a?b=c#d', 'http://example.com/', 'mailto:redakce@example.com'])(
    'keeps a link to %s',
    (href) => {
      const editor = make_editor(`<p><a href="${href}">odkaz</a></p>`)
      expect(editor.getHTML()).toBe(`<p><a href="${href}">odkaz</a></p>`)

      editor.chain().setContent('<p>a</p>').setTextSelection({ from: 1, to: 2 }).run()
      expect(editor.commands.setLink({ href })).toBe(true)
      expect(editor.getHTML()).toBe(`<p><a href="${href}">a</a></p>`)
    }
  )

  it.each([
    'javascript:alert(1)',
    'data:text/html,x',
    'vbscript:x',
    'ftp://example.com/',
    'tel:+420123456789',
    'sms:+420123456789',
    'file:///etc/passwd',
    '/clanky',
    '#kotva',
    '//example.com/',
    'example.com',
    'https://exa mple.com/',
  ])('drops a link to %s', (href) => {
    const editor = make_editor(`<p><a href="${href}">odkaz</a></p>`)
    expect(editor.getHTML()).toBe('<p>odkaz</p>')

    editor.chain().setContent('<p>a</p>').setTextSelection({ from: 1, to: 2 }).run()
    expect(editor.commands.setLink({ href })).toBe(false)
    expect(editor.getHTML()).toBe('<p>a</p>')
  })

  it('strips everything outside the allowlist from pasted HTML', () => {
    const editor = make_editor(
      '<h1 id="x" class="title" style="color: red">Nadpis</h1>' +
        '<p class="lead" style="text-align: center" dir="rtl" data-x="1">' +
        '<s>škrtnuté</s> <u>podtržené</u> <code>kód</code> <b>tučné</b> <i>kurzíva</i> ' +
        '<span style="font-weight: bold">styl</span> ' +
        '<a href="https://example.com/" target="_blank" rel="noopener" class="link" title="t">odkaz</a> ' +
        '<a href="javascript:alert(1)">zlý</a></p>' +
        '<hr><pre><code>blok kódu</code></pre>' +
        '<img src="https://example.com/a.png" alt="obrázek">' +
        '<ol start="3" type="a" reversed><li>položka</li></ol>' +
        '<table><tr><td>buňka</td></tr></table>' +
        '<script>alert(1)</script>'
    )
    const html = editor.getHTML()

    expect_html_within_contract(html)
    expect(html).toBe(
      '<p>Nadpis</p>' +
        '<p>škrtnuté podtržené kód <strong>tučné</strong> <em>kurzíva</em> ' +
        '<strong>styl</strong> <a href="https://example.com/">odkaz</a> zlý</p>' +
        '<p>blok kódu</p>' +
        '<ol><li><p>položka</p></li></ol>' +
        '<p>buňka</p>'
    )
  })
})

describe('content contract check', () => {
  // Proves the check above would catch a disallowed extension added to the editor later.
  const Strike = Mark.create({
    name: 'strike',
    parseHTML: () => [{ tag: 's' }],
    renderHTML: () => ['s', 0],
  })
  const Code = Mark.create({
    name: 'code',
    parseHTML: () => [{ tag: 'code' }],
    renderHTML: () => ['code', 0],
  })
  const HorizontalRule = Node.create({
    name: 'horizontalRule',
    group: 'block',
    parseHTML: () => [{ tag: 'hr' }],
    renderHTML: () => ['hr'],
  })
  const TextAlign = Extension.create({
    name: 'textAlign',
    addGlobalAttributes: () => [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          textAlign: {
            default: null,
            renderHTML: (attributes) =>
              attributes.textAlign ? { style: `text-align: ${attributes.textAlign}` } : {},
          },
        },
      },
    ],
  })

  it.each([
    ['strike', [Strike], 'mark "strike" renders <s>'],
    ['code', [Code], 'mark "code" renders <code>'],
    ['horizontal rule', [HorizontalRule], 'node "horizontalRule" renders <hr>'],
    ['text alignment', [TextAlign], 'extension "textAlign" is not reviewed'],
    ['text alignment', [TextAlign], 'node "paragraph" renders <p style>'],
  ])('reports an added %s extension', (_, added, violation) => {
    const editor = make_editor('', [...create_article_extensions(), ...added])

    expect(report_of(editor).violations.join('\n')).toContain(violation)
  })

  it('reports the stock link extension, which renders target, rel and class', () => {
    const editor = make_editor('', [
      ...create_article_extensions().filter((extension) => extension.name !== 'link'),
      Link,
    ])
    const violations = report_of(editor).violations.join('\n')

    expect(violations).toContain('mark "link" renders <a target>')
    expect(violations).toContain('mark "link" renders <a rel>')
  })

  it('reports a heading level outside h2 and h3', () => {
    const editor = make_editor('', [
      ...create_article_extensions().filter((extension) => extension.name !== 'heading'),
      Heading.configure({ levels: [2, 3, 4] }),
    ])

    expect(report_of(editor).violations).toContain(
      'node "heading" renders <h4>, which the API strips'
    )
  })

  it('reports the stock ordered list, which renders start', () => {
    const editor = make_editor('', [
      ...create_article_extensions().filter((extension) => extension.name !== 'orderedList'),
      OrderedList,
    ])

    expect(report_of(editor).violations.join('\n')).toContain(
      'node "orderedList" renders <ol start>'
    )
  })

  it('reports an allowed element the editor can no longer produce', () => {
    const editor = make_editor(
      '',
      create_article_extensions().filter((extension) => extension.name !== 'blockquote')
    )

    expect(report_of(editor).violations).toContain(
      'the API allows <blockquote>, but the editor cannot produce it'
    )
  })
})
