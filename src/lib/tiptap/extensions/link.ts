import Link from '@tiptap/extension-link'
import { is_allowed_link_href } from '../links'

// The link of every editor profile. The stock link also renders target, rel, class and title; the
// API keeps only href, and only with the schemes `is_allowed_link_href` accepts.
export const ContractLink = Link.extend({
  addAttributes() {
    return {
      href: {
        default: null,
        parseHTML: (element) => element.getAttribute('href'),
      },
    }
  },
}).configure({
  HTMLAttributes: { target: null, rel: null, class: null },
  openOnClick: false,
  autolink: true,
  linkOnPaste: true,
  defaultProtocol: 'https',
  isAllowedUri: (url) => is_allowed_link_href(url),
  shouldAutoLink: (url) => is_allowed_link_href(url),
})
