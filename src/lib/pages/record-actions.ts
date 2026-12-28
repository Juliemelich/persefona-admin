// What the buttons under the form of a page or a document do. `save` stores the form and leaves the
// record where it is, a draft or on the website; `publish` stores the form and publishes.
export type RecordAction = 'save' | 'publish' | 'unpublish' | 'delete'

export const RECORD_ACTION_LABELS = {
  publish: 'Zveřejnit',
  save_draft: 'Uložit jako koncept',
  save_published: 'Uložit změny',
  unpublish: 'Stáhnout z webu',
  delete: 'Smazat',
} as const
