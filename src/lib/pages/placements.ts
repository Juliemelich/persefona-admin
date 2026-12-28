import type {
  AdminPageDocument,
  AdminPlacementItem,
  DocumentUsage,
  PlacementItemKind,
  PlacementName,
  PublishStatus,
} from '../../types/page'

export const PLACEMENTS: PlacementName[] = ['legal', 'help', 'education']

// `where` follows „Zmizí“ in a sentence: „Zmizí ze seznamu Dokumenty…“.
export const PLACEMENT_TEXTS: Record<
  PlacementName,
  { title: string; description: string; where: string }
> = {
  legal: {
    title: 'Dokumenty v patičce',
    description:
      'Seznam na stránce Dokumenty, kam vede odkaz z patičky každé stránky. Dokud je prázdný, stránka jen řekne, že tu zatím nic není.',
    where: 'ze seznamu Dokumenty v patičce',
  },
  help: {
    title: 'Jak pomáháme',
    description:
      'Část Dokumenty na konci stránky Jak pomáháme. Dokud je seznam prázdný, na webu není.',
    where: 'ze stránky Jak pomáháme',
  },
  education: {
    title: 'Vzdělávání',
    description:
      'Část Dokumenty ke kurzům na stránce Vzdělávání. Dokud je seznam prázdný, na webu není.',
    where: 'ze stránky Vzdělávání',
  },
}

export function format_placements(placements: PlacementName[]) {
  return placements.map((placement) => PLACEMENT_TEXTS[placement].title).join(', ')
}

// „a, b a c“
export function join_list(items: string[]) {
  return items.length <= 1
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} a ${items[items.length - 1]}`
}

// Where a document or a page disappears from once it is taken off the website; empty when nowhere.
export function describe_disappearance(usage: DocumentUsage) {
  const places = [
    ...usage.placements.map((placement) => PLACEMENT_TEXTS[placement].where),
    ...usage.pages.map(({ title }) => `z příloh stránky „${title}“`),
  ]
  return places.length === 0 ? '' : `Zmizí ${join_list(places)}.`
}

// `maxPlacementItems` and `maxPageDocuments` in persefona-api `internal/pages`.
export const MAX_PLACEMENT_ITEMS = 50
export const MAX_PAGE_DOCUMENTS = 20

// One row of an ordered list of links. A page and a document may share an id, so rows are told apart
// by the kind too.
export type LinkedItem = {
  id: string
  record_id: string
  kind: PlacementItemKind
  title: string
  status: PublishStatus
}

export const ITEM_KIND_LABELS: Record<PlacementItemKind, string> = {
  page: 'Stránka',
  document: 'PDF',
}

export function to_linked_item(
  kind: PlacementItemKind,
  { id, title, status }: Pick<AdminPlacementItem | AdminPageDocument, 'id' | 'title' | 'status'>
): LinkedItem {
  return { id: `${kind}-${id}`, record_id: id, kind, title, status }
}
