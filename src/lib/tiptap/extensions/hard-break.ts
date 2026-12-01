import { Node } from '@tiptap/core'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    hardBreak: {
      setHardBreak: () => ReturnType
    }
  }
}

// A line break inside a paragraph, rendered as `<br>`. Written on @tiptap/core alone, since
// @tiptap/extension-hard-break is not among the approved dependencies.
export const HardBreak = Node.create({
  name: 'hardBreak',

  inline: true,

  group: 'inline',

  selectable: false,

  linebreakReplacement: true,

  parseHTML() {
    return [{ tag: 'br' }]
  },

  renderHTML() {
    return ['br']
  },

  renderText() {
    return '\n'
  },

  addCommands() {
    return {
      setHardBreak:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) {
            tr.replaceSelectionWith(this.type.create()).scrollIntoView()
          }
          return true
        },
    }
  },

  addKeyboardShortcuts() {
    return {
      'Mod-Enter': () => this.editor.commands.setHardBreak(),
      'Shift-Enter': () => this.editor.commands.setHardBreak(),
    }
  },
})
