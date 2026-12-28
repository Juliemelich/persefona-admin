import { ApiError, ApiValidationError } from '$lib/errors'
import { RICHTEXT_API_MESSAGES } from '$lib/richtext-messages'
import {
  WORKING_DRAFT_MARKER,
  WORKING_TEXT_MARKER,
  has_working_draft_marker,
  has_working_text_marker,
} from '$lib/translation/translation'
import type { PlacementName } from '../../types/page'
import { PLACEMENT_TEXTS } from './placements'

// Unlike "Kdo jsme" and "Kontakty", pages and documents have a draft, so a working text may be saved
// there; only publishing it, or saving it into a published record, is refused.
export const PAGE_MARKER_MESSAGE = `Text je pracovní. Zkontrolujte ho a smažte značku ${WORKING_TEXT_MARKER} nebo ${WORKING_DRAFT_MARKER}.`

export function has_any_marker(text: string) {
  return has_working_text_marker(text) || has_working_draft_marker(text)
}

// Every message of persefona-api `internal/pages` that reaches a field, in Czech. The ones with a
// number are matched by pattern below. A message the admin does not know gets a general text for its
// field, never the English one.
export const PAGE_API_MESSAGES: Record<string, string> = {
  ...RICHTEXT_API_MESSAGES,
  'Title is required.': 'Vyplňte název.',
  'Lead is required for publishing.': 'Na web patří i perex. Vyplňte ho.',
  'Content is required for publishing.': 'Na web patří i text stránky. Vyplňte ho.',
  'Enter a date as YYYY-MM-DD.': 'Zadejte platné datum.',
  'Date must be between 1990 and 2100.': 'Datum musí být mezi lety 1990 a 2100.',
  'Remove the working text marker before publishing.': PAGE_MARKER_MESSAGE,
  'Unsupported language.': 'Vyberte češtinu, nebo angličtinu.',
  'The list is required.': 'Seznam se neodeslal celý. Obnovte stránku a zkuste to znovu.',
  'Duplicate item.': 'V seznamu je dvakrát. Obnovte stránku a zkuste to znovu.',
  'Page not found.': 'Stránka už neexistuje. Odeberte ji ze seznamu a uložte znovu.',
  'Document not found.': 'Dokument už neexistuje. Odeberte ho ze seznamu a uložte znovu.',
  'Unknown placement.': 'Toto místo na webu už neexistuje. Obnovte stránku.',
  'Kind must be page or document.': 'Tuto položku nejde uložit. Obnovte stránku.',
  'Upload the PDF before publishing.': 'Před zveřejněním vyberte soubor PDF.',
  'A PDF file is required in the "file" field.': 'Vyberte soubor PDF.',
  'The PDF must not exceed 30 MB.': 'PDF může mít nejvýše 30 MB. Zmenšete ho a zkuste to znovu.',
  'The file is not a valid PDF.':
    'Soubor není platné PDF. Uložte dokument znovu jako PDF a zkuste to znovu.',
  'Encrypted or password-protected PDFs are not accepted.':
    'PDF je chráněné heslem nebo šifrované. Uložte ho bez hesla a ochrany a nahrajte znovu.',
  'The upload was interrupted. Try again.': 'Nahrávání se přerušilo. Zkuste to znovu.',
}

const PATTERNS: [RegExp, (count: string) => string][] = [
  [/^Must not exceed (\d+) characters\.$/, (count) => `Text může mít nejvýše ${count} znaků.`],
  [
    /^Must not exceed \d+ characters of HTML\.$/,
    () => 'Text je příliš dlouhý. Zkraťte ho, nebo ho rozdělte do více stránek.',
  ],
  [
    /^Must not contain more than (\d+) items\.$/,
    (count) => `Seznam může mít nejvýše ${count} položek.`,
  ],
]

export function translate_page_message(message: string) {
  if (Object.hasOwn(PAGE_API_MESSAGES, message)) {
    return PAGE_API_MESSAGES[message]
  }
  for (const [pattern, translate] of PATTERNS) {
    const match = pattern.exec(message)
    if (match) {
      return translate(match[1])
    }
  }
  return null
}

const GENERAL_FIELD_ERRORS: Record<string, string> = {
  title: 'Zkontrolujte název.',
  lead: 'Zkontrolujte perex.',
  content_html: 'Zkontrolujte text stránky.',
  effective_on: 'Zkontrolujte datum.',
  language: 'Zkontrolujte jazyk.',
  file: 'Server soubor odmítl. Zkontrolujte, že jde o PDF bez hesla, a zkuste to znovu.',
}

// The server's field errors in Czech, one message per field. `items[3]` stays as the API names it, so
// the list can point at the row.
export function get_page_field_errors(error: ApiValidationError) {
  const errors: Record<string, string> = {}
  for (const { field, message } of error.errors) {
    errors[field] ??=
      translate_page_message(message) ??
      GENERAL_FIELD_ERRORS[field] ??
      'Údaj se nepodařilo uložit. Obnovte stránku a zkuste to znovu.'
  }
  return errors
}

// The messages that do not belong to a field, worded in English.
const GENERAL_API_MESSAGES: Record<string, string> = {
  'Page not found.': 'Stránka už neexistuje. Mohl ji mezitím smazat někdo jiný.',
  'Document not found.': 'Dokument už neexistuje. Mohl ho mezitím smazat někdo jiný.',
  'Page is already published.':
    'Stránka už je na webu. Mohl ji mezitím zveřejnit někdo jiný. Obnovte stránku.',
  'Page is not published.':
    'Stránka už na webu není. Mohl ji mezitím stáhnout někdo jiný. Obnovte stránku.',
  'Page is in use.':
    'Na stránku vede odkaz z webu. Nejdřív zrušte zaškrtnutí všech míst, uložte to a pak ji smažte.',
  'This page cannot be deleted.': 'Tuto stránku web potřebuje, smazat ji nejde.',
  'Could not allocate a unique slug. Try again.':
    'Z názvu se nepodařilo vytvořit jedinečnou adresu. Zkuste stránku uložit znovu.',
  'Document is already published.':
    'Dokument už je na webu. Mohl ho mezitím zveřejnit někdo jiný. Obnovte stránku.',
  'Document is not published.':
    'Dokument už na webu není. Mohl ho mezitím stáhnout někdo jiný. Obnovte stránku.',
  'Document is in use.':
    'Dokument se ještě používá. Nejdřív zrušte zaškrtnutí všech míst, odeberte ho z příloh stránek a pak ho smažte.',
  'Too many uploads in progress. Try again later.':
    'Nahrávání je teď přetížené. Zkuste to prosím za chvíli.',
  'File storage is temporarily unavailable.':
    'Úložiště souborů je teď nedostupné. Zkuste to prosím za chvíli.',
}

export function get_page_error_message(error: unknown) {
  if (error instanceof ApiValidationError) {
    return 'Opravte zvýrazněná pole a zkuste to znovu.'
  }
  if (error instanceof ApiError && Object.hasOwn(GENERAL_API_MESSAGES, error.message)) {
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

// For an action with no field to mark, such as saving an order: the field errors themselves are shown.
export function get_page_action_error(error: unknown) {
  return error instanceof ApiValidationError
    ? Object.values(get_page_field_errors(error)).join(' ')
    : get_page_error_message(error)
}

// What the API said about the places. `sent` turns `placements[1]` back into the name of the place.
export function get_placements_error(error: ApiValidationError, sent: PlacementName[]) {
  return error.errors
    .filter(({ field }) => field.startsWith('placements'))
    .map(({ field, message }) => {
      const name = sent[Number(/\[(\d+)\]/.exec(field)?.[1] ?? -1)]
      const text = translate_page_message(message) ?? 'Místo se nepodařilo uložit. Obnovte stránku.'
      return name ? `${PLACEMENT_TEXTS[name].title}: ${text}` : text
    })
    .join(' ')
}
