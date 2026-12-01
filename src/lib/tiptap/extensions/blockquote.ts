import { Node, wrappingInputRule } from '@tiptap/core'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    blockquote: {
      toggleBlockquote: () => ReturnType
    }
  }
}

// A quote rendered as a bare `<blockquote>`. Written on @tiptap/core alone, since
// @tiptap/extension-blockquote is not among the approved dependencies.
export const Blockquote = Node.create({
  name: 'blockquote',

  content: 'block+',

  group: 'block',

  defining: true,

  parseHTML() {
    return [{ tag: 'blockquote' }]
  },

  renderHTML() {
    return ['blockquote', 0]
  },

  addCommands() {
    return {
      toggleBlockquote:
        () =>
        ({ commands }) =>
          commands.toggleWrap(this.name),
    }
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Shift-b': () => this.editor.commands.toggleBlockquote(),
    }
  },

  addInputRules() {
    return [wrappingInputRule({ find: /^\s*>\s$/, type: this.type })]
  },
})
