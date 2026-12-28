import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import type { DocumentRequest } from '../../types/api'
import type { AdminDocument, DocumentLanguage } from '../../types/page'
import { PAGE_MARKER_MESSAGE, has_any_marker } from './page-messages'
import { describe_disappearance } from './placements'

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
  is_published: boolean
): DocumentFormErrors {
  const title = form.title.trim()
  if (title === '') {
    return { title: 'Vyplňte název.' }
  }
  if ([...title].length > MAX_DOCUMENT_TITLE) {
    return { title: `Název může mít nejvýše ${MAX_DOCUMENT_TITLE} znaků.` }
  }
  return is_published && has_any_marker(title) ? { title: PAGE_MARKER_MESSAGE } : {}
}

export function is_document_used({ used_in }: Pick<AdminDocument, 'used_in'>) {
  return used_in.pages.length > 0 || used_in.placements.length > 0
}

// Why a draft cannot be published, or '' when it can.
export function get_document_publish_block(
  document: Pick<AdminDocument, 'title' | 'file_size_bytes'>
) {
  if (document.file_size_bytes === null) {
    return 'Publikovat půjde, až nahrajete soubor PDF.'
  }
  return has_any_marker(document.title)
    ? 'Publikovat půjde, až z názvu smažete pracovní značku.'
    : ''
}

export type DocumentAction = 'publish' | 'unpublish' | 'delete'

export const DOCUMENT_ACTION_LABELS: Record<DocumentAction, string> = {
  publish: 'Publikovat',
  unpublish: 'Stáhnout z webu',
  delete: 'Smazat',
}

export const DOCUMENT_ACTION_DONE: Record<DocumentAction, string> = {
  publish: 'Dokument byl publikován',
  unpublish: 'Dokument byl stažen z webu',
  delete: 'Dokument byl smazán',
}

export const DOCUMENT_ACTION_ERROR_TITLES: Record<DocumentAction, string> = {
  publish: 'Dokument se nepodařilo publikovat',
  unpublish: 'Dokument se nepodařilo stáhnout z webu',
  delete: 'Dokument se nepodařilo smazat',
}

export function get_document_confirmation(
  action: DocumentAction,
  document: Pick<AdminDocument, 'title' | 'used_in'>
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    const disappearance = describe_disappearance(document.used_in)
    return {
      title: 'Stáhnout dokument z webu',
      text: `Stáhnout dokument „${document.title}“ z webu? ${disappearance ? `${disappearance} ` : ''}Jeho PDF už na webu nepůjde otevřít. Dokument se vrátí mezi koncepty.`,
      confirm_label: DOCUMENT_ACTION_LABELS.unpublish,
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat dokument',
      text: `Smazat dokument „${document.title}“? Dokument i jeho PDF zmizí z administrace i z webu a nepůjdou obnovit.`,
      confirm_label: DOCUMENT_ACTION_LABELS.delete,
    }
  }
  return null
}
