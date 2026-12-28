import type {
  AdminDocument,
  AdminPage,
  AdminPlacementItem,
  DocumentUsage,
  PlacementItemKind,
  PlacementName,
  PublishStatus,
} from '../../types/page'

export const PLACEMENTS: PlacementName[] = ['legal', 'help_violence', 'help_anger', 'education']

// `where` follows „Zmizí“ in a sentence: „Zmizí ze seznamu Dokumenty…“.
export const PLACEMENT_TEXTS: Record<
  PlacementName,
  { title: string; description: string; where: string }
> = {
  legal: {
    title: 'Dokumenty v patičce',
    description: 'Seznam, na který vede odkaz z patičky každé stránky.',
    where: 'ze seznamu Dokumenty v patičce',
  },
  help_violence: {
    title: 'Jak pomáháme: zažívám násilí',
    description: 'Pod službami v záložce „Zažívám násilí v blízkém vztahu“.',
    where: 'ze stránky Jak pomáháme (zažívám násilí)',
  },
  help_anger: {
    title: 'Jak pomáháme: zvládání vzteku',
    description: 'Pod programy v záložce „Nezvládám vztek v blízkých vztazích“.',
    where: 'ze stránky Jak pomáháme (zvládání vzteku)',
  },
  education: {
    title: 'Vzdělávání',
    description: 'Dokumenty ke kurzům na stránce Vzdělávání.',
    where: 'ze stránky Vzdělávání',
  },
}

// The order of the checkboxes, whatever order they were ticked in.
export function sort_placements(placements: PlacementName[]) {
  return PLACEMENTS.filter((placement) => placements.includes(placement))
}

export function has_same_placements(a: PlacementName[], b: PlacementName[]) {
  return sort_placements(a).join() === sort_placements(b).join()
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

// The attachments of a page that are on the website: `removable` belong to this page only, `kept`
// are linked from somewhere else too, so they stay when the page goes. A draft page counts as well:
// its attachment would be missing once somebody publishes it.
export function split_attachments(
  page: Pick<AdminPage, 'id' | 'documents'>,
  library: AdminDocument[]
) {
  const published = page.documents
    .map(({ id }) => library.find((document) => document.id === id))
    .filter((document) => document?.status === 'published') as AdminDocument[]
  const is_used_elsewhere = ({ used_in }: AdminDocument) =>
    used_in.placements.length > 0 || used_in.pages.some(({ id }) => id !== page.id)
  return {
    removable: published.filter((document) => !is_used_elsewhere(document)),
    kept: published.filter(is_used_elsewhere),
  }
}

// „Leták“ (Vzdělávání, stránka „Stížnosti“)
export function describe_other_use({ title, used_in }: AdminDocument, page_id: string) {
  const places = [
    ...used_in.placements.map((placement) => PLACEMENT_TEXTS[placement].title),
    ...used_in.pages.filter(({ id }) => id !== page_id).map((page) => `stránka „${page.title}“`),
  ]
  return `„${title}“ (${places.join(', ')})`
}

// `maxPageDocuments` in persefona-api `internal/pages`.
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
  { id, title, status }: Pick<AdminPlacementItem, 'id' | 'title' | 'status'>
): LinkedItem {
  return { id: `${kind}-${id}`, record_id: id, kind, title, status }
}

// The order chosen here applied to what the list holds now, so saving an order never removes a link
// (or a service) somebody added meanwhile, nor brings back one they removed.
export function merge_order<T extends { id: string }>(ordered: T[], current: T[]) {
  const by_id = new Map(current.map((item) => [item.id, item]))
  const kept = ordered.flatMap(({ id }) => by_id.get(id) ?? [])
  return [...kept, ...current.filter(({ id }) => !kept.some((item) => item.id === id))]
}
