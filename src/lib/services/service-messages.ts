import { MESSAGES as LIST_MESSAGES } from '$lib/courses/course-form'
import { ApiError, ApiValidationError } from '$lib/errors'
import { RICHTEXT_API_MESSAGES } from '$lib/richtext-messages'
import {
  TRANSLATION_MESSAGES,
  WORKING_TEXT_MARKER,
  get_translation_error_message,
} from '$lib/translation/translation'

// The two languages a service is edited in; each has a form, a state and buttons of its own.
export type ServiceLanguage = 'cs' | 'en'

export type ServiceFormErrors = Record<string, string>

export const MESSAGES = {
  group_required: 'Vyberte záložku.',
  title_required: 'Vyplňte název.',
  title_taken: 'V této záložce už je služba se stejným názvem. Změňte název, nebo záložku.',
  description_required: 'Na web patří i popis. Vyplňte ho.',
  eyebrow_all_caps: LIST_MESSAGES.field_all_caps,
  tag_blank: LIST_MESSAGES.item_blank,
  tag_duplicate: LIST_MESSAGES.item_duplicate,
  detail_too_long: 'Podrobnosti jsou příliš dlouhé. Zkraťte je.',
  too_long: LIST_MESSAGES.too_long,
  too_many_tags: LIST_MESSAGES.too_many_items,
  marker: {
    cs: `Text je pracovní. Zkontrolujte ho a smažte značku ${WORKING_TEXT_MARKER}.`,
    en: TRANSLATION_MESSAGES.marker,
  } satisfies Record<ServiceLanguage, string>,
}

// Every message of persefona-api `internal/services` that reaches a field, in Czech. The ones with a
// number are matched below, the working text marker depends on the language.
export const SERVICE_API_MESSAGES: Record<string, string> = {
  ...RICHTEXT_API_MESSAGES,
  'Group must be violence or anger.': MESSAGES.group_required,
  'Title is required.': MESSAGES.title_required,
  'Title is required for publishing.': MESSAGES.title_required,
  'Description is required for publishing.': MESSAGES.description_required,
  'Another service of this group has the same title.': MESSAGES.title_taken,
  'Write the note in normal case; the website capitalises it.': MESSAGES.eyebrow_all_caps,
  'Item must not be blank.': MESSAGES.tag_blank,
  'Duplicate item.': MESSAGES.tag_duplicate,
  'Field is required.': TRANSLATION_MESSAGES.required,
  'Must list every service of the group exactly once.':
    'Pořadí se neodeslalo celé. Obnovte stránku a zkuste to znovu.',
}

const MARKER_API_MESSAGE = 'Remove the working text marker before publishing.'

const PATTERNS: [RegExp, (limit: number) => string][] = [
  [/^Must not exceed (\d+) characters\.$/, MESSAGES.too_long],
  [/^Must not exceed (\d+) characters of HTML\.$/, () => MESSAGES.detail_too_long],
  [/^Must not contain more than (\d+) items\.$/, MESSAGES.too_many_tags],
]

export function translate_service_message(message: string, language: ServiceLanguage) {
  if (message === MARKER_API_MESSAGE) {
    return MESSAGES.marker[language]
  }
  if (Object.hasOwn(SERVICE_API_MESSAGES, message)) {
    return SERVICE_API_MESSAGES[message]
  }
  for (const [pattern, translate] of PATTERNS) {
    const match = pattern.exec(message)
    if (match) {
      return translate(Number(match[1]))
    }
  }
  return null
}

const GENERAL_FIELD_ERRORS: Record<string, string> = {
  group: 'Zkontrolujte záložku.',
  title: 'Zkontrolujte název.',
  eyebrow: 'Zkontrolujte poznámku.',
  description: 'Zkontrolujte popis.',
  tags: 'Zkontrolujte štítek.',
  detail_html: 'Zkontrolujte podrobnosti.',
}

// The server's field errors in Czech, one message per field, keyed as the API names it (`tags[2]`).
export function get_service_field_errors(
  error: ApiValidationError,
  language: ServiceLanguage
): ServiceFormErrors {
  const errors: ServiceFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field] ??=
      translate_service_message(message, language) ??
      GENERAL_FIELD_ERRORS[field.replace(/\[.*$/, '')] ??
      'Údaj se nepodařilo uložit. Obnovte stránku a zkuste to znovu.'
  }
  return errors
}

// The messages that do not belong to a field, worded in English.
const GENERAL_API_MESSAGES: Record<string, string> = {
  'Service not found.': 'Služba už neexistuje. Mohl ji mezitím smazat někdo jiný.',
  'Invalid service ID.': 'Služba neexistuje. Odkaz na ni je chybný.',
  'Service is already published.':
    'Služba už je na webu. Mohl ji mezitím zveřejnit někdo jiný. Obnovte stránku.',
  'Service is not published.':
    'Služba už na webu není. Mohl ji mezitím stáhnout někdo jiný. Obnovte stránku.',
  'Service list changed; reload and try again.':
    'Seznam služeb se mezitím změnil. Obnovte stránku a zkuste to znovu.',
}

// The rest, such as a lost connection or an ended session, is worded the same as for translations.
export function get_service_error_message(error: unknown) {
  if (error instanceof ApiError && Object.hasOwn(GENERAL_API_MESSAGES, error.message)) {
    return GENERAL_API_MESSAGES[error.message]
  }
  return get_translation_error_message(error)
}

// For saving an order, which has no field to mark: the field errors themselves are shown.
export function get_service_order_error(error: unknown) {
  return error instanceof ApiValidationError
    ? Object.values(get_service_field_errors(error, 'cs')).join(' ')
    : get_service_error_message(error)
}
