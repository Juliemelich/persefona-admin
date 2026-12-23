import { Editor, mergeAttributes, type AnyExtension, type EditorOptions } from '@tiptap/core'
import Bold from '@tiptap/extension-bold'
import Document from '@tiptap/extension-document'
import Heading from '@tiptap/extension-heading'
import Italic from '@tiptap/extension-italic'
import { BulletList, ListItem, OrderedList } from '@tiptap/extension-list'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { Blockquote } from './extensions/blockquote'
import { HardBreak } from './extensions/hard-break'
import { ContractLink } from './extensions/link'

// The article body editor. Its schema is one contract with the API sanitizer (persefona-api
// `richtext.SanitizeArticleHTML`): p, br, strong, em, h2, h3, ul, ol, li, blockquote, and a with
// only href, only http, https and mailto. Do not add an extension, mark or
// attribute the API would strip; `article-editor.svelte.spec.ts` checks the real editor against
// that allowlist.
export function create_article_extensions(): AnyExtension[] {
  return [
    Document,
    Paragraph,
    Text,
    Heading.configure({ levels: [2, 3] }),
    Bold,
    Italic,
    BulletList,
    // The stock list keeps `start` and `type`, neither of which the API allows on `ol`.
    OrderedList.extend({
      addAttributes() {
        return {}
      },
      renderHTML({ HTMLAttributes }) {
        return ['ol', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
      },
    }),
    ListItem,
    Blockquote,
    HardBreak,
    ContractLink,
  ]
}

export function create_article_editor(options: Partial<Omit<EditorOptions, 'extensions'>>) {
  return new Editor({ ...options, extensions: create_article_extensions() })
}
