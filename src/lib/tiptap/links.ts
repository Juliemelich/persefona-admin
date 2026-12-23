// The schemes the API keeps on `a[href]` (persefona-api `internal/richtext`, every profile). Relative
// URLs are not allowed there either.
export const ALLOWED_LINK_PROTOCOLS = ['http:', 'https:', 'mailto:']

// The API drops an href containing whitespace and one Go's URL parser rejects, such as a control
// character or a `%` without two hex digits after it. The browser parser would accept those.
const UNSAFE_HREF_PATTERN = /\s|%(?![0-9a-f]{2})/i

function has_control_character(text: string) {
  return [...text].some((character) => {
    const code = character.charCodeAt(0)
    return code <= 0x1f || code === 0x7f
  })
}

// Whether the API keeps a link to `href`. Anything the API would strip is rejected here, so the
// editor never holds a link that silently disappears on save.
export function is_allowed_link_href(href: string | null | undefined) {
  if (!href || UNSAFE_HREF_PATTERN.test(href) || has_control_character(href)) {
    return false
  }

  let url: URL
  try {
    // Without a base, a relative URL does not parse.
    url = new URL(href)
  } catch {
    return false
  }

  if (!ALLOWED_LINK_PROTOCOLS.includes(url.protocol)) {
    return false
  }

  if (url.protocol === 'mailto:') {
    return url.pathname !== ''
  }

  return url.hostname !== ''
}
