import { Editor, type AnyExtension, type EditorOptions } from '@tiptap/core'
import Bold from '@tiptap/extension-bold'
import Document from '@tiptap/extension-document'
import Italic from '@tiptap/extension-italic'
import Paragraph from '@tiptap/extension-paragraph'
import Text from '@tiptap/extension-text'
import { HardBreak } from './extensions/hard-break'
import { ContractLink } from './extensions/link'

// The editor of the "Kdo jsme" text. Its schema is one contract with the API sanitizer
// (persefona-api `richtext.SanitizeAboutHTML`): p, br, strong, em, and a with only href, only http,
// https and mailto. The website sets the text in two columns, so headings, lists and quotes are
// left out; pasted ones become paragraphs. `about-editor.svelte.spec.ts` checks the real editor
// against that allowlist.
export function create_about_extensions(): AnyExtension[] {
  return [Document, Paragraph, Text, Bold, Italic, HardBreak, ContractLink]
}

export function create_about_editor(options: Partial<Omit<EditorOptions, 'extensions'>>) {
  return new Editor({ ...options, extensions: create_about_extensions() })
}
