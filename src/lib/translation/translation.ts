import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiError, ApiValidationError } from '$lib/errors'
import type { TranslationState } from '../../types/translation'

// What every translated page or record of the admin shares: the state shown to staff, the actions
// and the messages of the API `translation` package. The fields belong to each section.

export type TranslationLook = 'missing' | 'draft' | 'published' | 'outdated'

export function get_translation_look(state: Pick<TranslationState, 'status' | 'is_outdated'>): {
  look: TranslationLook
  label: string
} {
  if (state.status === 'missing') {
    return { look: 'missing', label: 'Chybí' }
  }
  const label = state.status === 'published' ? 'Zveřejněno' : 'Koncept'
  return state.is_outdated
    ? { look: 'outdated', label: `${label}, k aktualizaci` }
    : { look: state.status, label }
}

export type TranslationAction = 'publish' | 'unpublish' | 'delete'

export const TRANSLATION_ACTION_LABELS: Record<TranslationAction, string> = {
  publish: 'Zveřejnit překlad',
  unpublish: 'Stáhnout překlad z webu',
  delete: 'Smazat překlad',
}

export const TRANSLATION_ACTION_PROGRESS: Record<TranslationAction, string> = {
  publish: 'Zveřejňování překladu…',
  unpublish: 'Stahování překladu z webu…',
  delete: 'Mazání překladu…',
}

export const TRANSLATION_ACTION_DONE: Record<TranslationAction, string> = {
  publish: 'Anglický překlad byl zveřejněn.',
  unpublish: 'Anglický překlad byl stažen z webu.',
  delete: 'Anglický překlad byl smazán.',
}

export const TRANSLATION_ACTION_ERROR_TITLES: Record<TranslationAction, string> = {
  publish: 'Překlad se nepodařilo zveřejnit',
  unpublish: 'Překlad se nepodařilo stáhnout z webu',
  delete: 'Překlad se nepodařilo smazat',
}

export function get_translation_confirmation(
  action: TranslationAction
): ConfirmationRequest | null {
  if (action === 'unpublish') {
    return {
      title: 'Stáhnout překlad z webu',
      text: 'Stáhnout anglický překlad z webu? Vrátí se mezi koncepty. Česká verze zůstane beze změny.',
      confirm_label: TRANSLATION_ACTION_LABELS.unpublish,
    }
  }
  if (action === 'delete') {
    return {
      title: 'Smazat překlad',
      text: 'Smazat anglický překlad? Zmizí z administrace i z webu a nepůjde obnovit. Česká verze zůstane beze změny.',
      confirm_label: TRANSLATION_ACTION_LABELS.delete,
    }
  }
  return null
}

// Mark a working text nobody has approved yet, in the language of the text. The API refuses to publish
// a text with either of them, or to save one into a published record, in both languages: a marker of
// the other language is as unfinished as its own one. Approving a text means removing it on purpose.
export const WORKING_DRAFT_MARKER = '[WORKING DRAFT]'
export const WORKING_TEXT_MARKER = '[PRACOVNÍ TEXT]'

const MARKERS = `${WORKING_TEXT_MARKER} nebo ${WORKING_DRAFT_MARKER}`

const squash = (text: string) => text.replace(/\s/g, '').toLowerCase()

// Compared like the API: letter case and spaces do not matter. Takes plain text, not HTML.
export function has_working_marker(text: string) {
  const squashed = squash(text)
  return [WORKING_DRAFT_MARKER, WORKING_TEXT_MARKER].some((marker) =>
    squashed.includes(squash(marker))
  )
}

// For the Czech text of the always public pages ("Kdo jsme" and "Kontakty"): they have no draft, so
// the API refuses to save them with a marker at all.
export const WORKING_TEXT_MESSAGE = `Uložený text je hned na webu, pracovní sem nepatří. Dokončete ho a smažte značku ${MARKERS}.`

export const TRANSLATION_MESSAGES = {
  marker: `Text je pracovní. Zkontrolujte ho a smažte značku ${MARKERS}.`,
  required: 'Překlad se neodeslal celý. Obnovte stránku a zkuste to znovu.',
}

// The API's field message (`translation.MsgWorkingText`), the same in every section.
export const API_MARKER_MESSAGE = 'Remove the working text marker before publishing.'

// Whether the API refused a text because of a marker, so the page can say so instead of asking for
// missing content.
export function has_marker_error(error: ApiValidationError) {
  return error.errors.some(({ message }) => message === API_MARKER_MESSAGE)
}

// For a record with a draft, after a refused publish. `where` names what to open or correct.
export function get_marker_publish_message(where: string) {
  return `${where} obsahuje pracovní text. Dokončete ho, smažte značku ${MARKERS} a zkuste to znovu.`
}

const API_MESSAGES: Record<string, string> = {
  [API_MARKER_MESSAGE]: TRANSLATION_MESSAGES.marker,
  'Field is required.': TRANSLATION_MESSAGES.required,
}

// Czech text of a field message every translation can get, or undefined for the section's own ones.
export function translate_translation_message(message: string): string | undefined {
  return API_MESSAGES[message]
}

const RELOAD = 'Obnovte stránku.'

// The messages of the API that do not belong to a field, worded in English.
const GENERAL_API_MESSAGES: Record<string, string> = {
  'Unsupported language.': 'Tento jazyk administrace neumí uložit. Kontaktujte správce.',
  'Translation not found.': `Překlad už neexistuje. Mohl ho mezitím smazat někdo jiný. ${RELOAD}`,
  'Translation not available.': `Překlad zatím není zveřejněný. ${RELOAD}`,
  'Translation is already published.': `Překlad už je zveřejněný. Mohl ho mezitím zveřejnit někdo jiný. ${RELOAD}`,
  'Translation is not published.': `Překlad už není zveřejněný. Mohl ho mezitím stáhnout někdo jiný. ${RELOAD}`,
}

export function get_translation_error_message(error: unknown) {
  if (error instanceof ApiValidationError) {
    return 'Opravte zvýrazněná pole a zkuste to znovu.'
  }
  if (error instanceof ApiError && GENERAL_API_MESSAGES[error.message]) {
    return GENERAL_API_MESSAGES[error.message]
  }
  if (error instanceof ApiError && error.status === 401) {
    return 'Přihlášení vypršelo. Přihlaste se prosím znovu.'
  }
  if (error instanceof TypeError) {
    return 'Zkontrolujte připojení k internetu a zkuste to znovu.'
  }
  return 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.'
}
