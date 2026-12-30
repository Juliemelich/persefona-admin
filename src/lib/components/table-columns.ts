import type { Snippet } from 'svelte'

export type TableCellContext = {
  // The cell is on a card, so its controls need the 44 px target.
  is_card: boolean
  index: number
}

export type TableColumn<Row> = {
  // Also names the value on a card.
  label: string
  cell: Snippet<[Row, TableCellContext]>
  // Where the value goes on a card. `field` shows it with its label; `hidden` leaves it out.
  card: 'title' | 'status' | 'field' | 'actions' | 'hidden'
  // Classes of the cells and of the heading in the table.
  class?: string
  head_class?: string
}

// Narrower lists are shown as cards. It is the width of the list, not of the window, because the
// sidebar takes a part of the window.
export const CARDS_BELOW_WIDTH = 720
