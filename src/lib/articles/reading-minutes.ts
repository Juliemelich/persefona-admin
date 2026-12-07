// Go's `unicode.IsSpace`, which `strings.Fields` splits on. JavaScript's `\s` differs: it has no
// U+0085 and adds U+FEFF.
const WHITESPACE_PATTERN =
  /[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/

// Named references that decode to whitespace. Any other reference decodes to visible characters,
// which stay part of a word either way, so only these change the count.
const WHITESPACE_ENTITIES: Record<string, string> = {
  nbsp: '\u00a0',
  ensp: '\u2002',
  emsp: '\u2003',
  emsp13: '\u2004',
  emsp14: '\u2005',
  numsp: '\u2007',
  puncsp: '\u2008',
  thinsp: '\u2009',
  ThinSpace: '\u2009',
  hairsp: '\u200a',
  VeryThinSpace: '\u200a',
  MediumSpace: '\u205f',
  Tab: '\t',
  NewLine: '\n',
}

function decode_whitespace_references(text: string) {
  return text.replace(
    /&(?:#x([0-9a-f]+)|#([0-9]+)|([a-z0-9]+));?/gi,
    (reference, hex, dec, name) => {
      if (hex || dec) {
        const code_point = parseInt(hex ?? dec, hex ? 16 : 10)
        return code_point <= 0x10ffff ? String.fromCodePoint(code_point) : reference
      }
      return WHITESPACE_ENTITIES[name] ?? reference
    }
  )
}

// The visible words of an HTML fragment, counted like the persefona-api reading time: every tag is
// replaced by a space (so `<h2>a</h2><h3>b</h3>` is two words), references are decoded and the
// text is split on whitespace.
export function get_reading_words(html: string) {
  const text = decode_whitespace_references(html.replace(/<[^>]*>/g, ' '))
  return text.split(WHITESPACE_PATTERN).filter((word) => word !== '')
}

export function has_visible_text(html: string) {
  return get_reading_words(html).length > 0
}
