import { describe, expect, it } from 'vitest'
import { is_allowed_link_href } from './links'

describe('is_allowed_link_href', () => {
  it.each([
    'https://example.com',
    'https://example.com/clanky?strana=2#obsah',
    'http://example.com/',
    'HTTPS://EXAMPLE.COM/',
    'mailto:redakce@example.com',
    'mailto:redakce@example.com?subject=Dotaz',
  ])('accepts %s', (href) => {
    expect(is_allowed_link_href(href)).toBe(true)
  })

  it.each([
    ['an empty value', ''],
    ['a missing value', undefined],
    ['javascript', 'javascript:alert(1)'],
    ['obfuscated javascript', 'java\tscript:alert(1)'],
    ['data', 'data:text/html,<script>alert(1)</script>'],
    ['vbscript', 'vbscript:msgbox(1)'],
    ['ftp', 'ftp://example.com/'],
    ['tel', 'tel:+420123456789'],
    ['sms', 'sms:+420123456789'],
    ['file', 'file:///etc/passwd'],
    ['a relative path', '/clanky'],
    ['a relative file', 'clanky/prvni'],
    ['a fragment', '#obsah'],
    ['a protocol-relative URL', '//example.com/'],
    ['a bare domain', 'example.com'],
    ['http without a host', 'http://'],
    ['mailto without an address', 'mailto:'],
    ['surrounding whitespace', ' https://example.com/'],
    ['inner whitespace', 'https://example.com/a b'],
    ['a control character', 'https://example.com/\u0001'],
    ['a malformed escape', 'https://example.com/%zz'],
  ])('rejects %s', (_, href) => {
    expect(is_allowed_link_href(href)).toBe(false)
  })
})
