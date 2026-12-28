import { Editor, type AnyExtension, type EditorOptions } from '@tiptap/core'
import Bold from '@tiptap/extension-bold'
import Document from '@tiptap/extension-document'
import Italic from '@tiptap/extension-italic'
import { BulletList, ListItem } from '@tiptap/extension-list'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { HardBreak } from './extensions/hard-break'
import { ContractLink } from './extensions/link'
import { ContractOrderedList } from './extensions/ordered-list'

// The editor of a "text with lists", used on the contacts page. Its schema is one contract with the
// API sanitizer (persefona-api `richtext.SanitizeListHTML`): p, br, strong, em, ul, ol, li, and a
// with only href, only http, https and mailto. The website gives each text its heading, so there are
// none here; pasted ones become paragraphs. `list-editor.svelte.spec.ts` checks the real editor
// against that allowlist.
export function create_list_extensions(): AnyExtension[] {
  return [
    Document,
    Paragraph,
    Text,
    Bold,
    Italic,
    BulletList,
    ContractOrderedList,
    ListItem,
    HardBreak,
    ContractLink,
  ]
}

export function create_list_editor(options: Partial<Omit<EditorOptions, 'extensions'>>) {
  return new Editor({ ...options, extensions: create_list_extensions() })
}
