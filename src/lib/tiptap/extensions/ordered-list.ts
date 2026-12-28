import { mergeAttributes } from '@tiptap/core'
import { OrderedList } from '@tiptap/extension-list'

// The stock list keeps `start` and `type`, neither of which the API allows on `ol`.
export const ContractOrderedList = OrderedList.extend({
  addAttributes() {
    return {}
  },
  renderHTML({ HTMLAttributes }) {
    return ['ol', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
  },
})
