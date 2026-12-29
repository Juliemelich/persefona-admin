import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import type { DocumentRequest } from '../../types/api'
import type { AdminDocument, DocumentLanguage } from '../../types/page'
import { has_working_marker } from '$lib/translation/translation'
import { PAGE_MARKER_MESSAGE } from './page-messages'
import { describe_disappearance, join_list } from './placements'
import { RECORD_ACTION_LABELS, type RecordAction } from './record-actions'

export const MAX_DOCUMENT_TITLE = 120

export const DOCUMENT_LANGUAGES: { value: DocumentLanguage; label: string }[] = [
  { value: 'cs', label: 'Čeština' },
  { value: 'en', label: 'Angličtina' },
]

export type DocumentFormData = { title: string; language: DocumentLanguage }
export type DocumentFormErrors = Partial<Record<keyof DocumentFormData, string>>

export function to_document_request(form: DocumentFormData): DocumentRequest {
  return { title: form.title.trim(), language: form.language }
}

// A working title may stay in a draft; a published document shows it on the website at once.
export function validate_document_form(
  form: DocumentFormData,
  is_public: boolean
): DocumentFormErrors {
  const title = form.title.trim()
  if (title === '') {
    return { title: 'Vyplňte název.' }
  }
  if ([...title].length > MAX_DOCUMENT_TITLE) {
    return { title: `Název může mít nejvýše ${MAX_DOCUMENT_TITLE} znaků.` }
  }
  return is_public && has_working_marker(title) ? { title: PAGE_MARKER_MESSAGE } : {}
}

// What a document needs before it goes to the website, besides a finished title.
export const MISSING_PDF_MESSAGE = 'Vyberte soubor PDF. Bez něj dokument nejde zveřejnit.'

// Why a stored document cannot be deleted yet, or '' when it can.
export function get_document_delete_block({ used_in }: Pick<AdminDocument, 'used_in'>) {
  const steps = [
    ...(used_in.placements.length > 0 ? ['zrušíte zaškrtnutí všech míst a uložíte to'] : []),
    ...(used_in.pages.length > 0
      ? [
          `dokument odeberete z příloh ${used_in.pages.length === 1 ? 'stránky' : 'stránek'} ${join_list(used_in.pages.map(({ title }) => `„${title}“`))}`,
        ]
      : []),
  ]
  return steps.length === 0 ? '' : `Smazat půjde, až ${steps.join(' a ')}.`
}

export function get_document_confirmation(
  action: RecordAction,
  document: Pick<AdminDocument, 'title' | 'used_in'>
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    const disappearance = describe_disappearance(document.used_in)
    return {
      title: 'Stáhnout dokument z webu',
      text: `Stáhnout dokument „${document.title}“ z webu? ${disappearance ? `${disappearance} ` : ''}Jeho PDF už na webu nepůjde otevřít. Dokument se vrátí mezi koncepty.`,
      confirm_label: RECORD_ACTION_LABELS.unpublish,
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat dokument',
      text: `Smazat dokument „${document.title}“? Dokument i jeho PDF zmizí z administrace i z webu a nepůjdou obnovit.`,
      confirm_label: RECORD_ACTION_LABELS.delete,
    }
  }
  return null
}
