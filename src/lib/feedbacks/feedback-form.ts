import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { count_characters, MESSAGES as LIST_MESSAGES } from '$lib/courses/course-form'
import { ApiError, ApiValidationError } from '$lib/errors'
import { RECORD_ACTION_LABELS } from '$lib/pages/record-actions'
import { MESSAGES as SERVICE_MESSAGES } from '$lib/services/service-messages'
import {
  get_translation_error_message,
  has_working_text_marker,
} from '$lib/translation/translation'
import type { FeedbackRequest } from '../../types/api'
import type { AdminCourseFeedback, ConsentForm } from '../../types/education'

// The limits of persefona-api `internal/coursefeedbacks`, counted in characters.
export const FEEDBACK_LIMITS = { quote: 400, signature: 80, course: 120 } as const

// How many published feedbacks the website shows (`coursefeedbacks.MaxPublic`).
export const MAX_ON_WEBSITE = 6

// Catches typing errors only, as in the API.
export const FIRST_CONSENT_DATE = '2005-01-01'

export const CONSENT_FORMS: { value: ConsentForm; label: string }[] = [
  { value: 'paper', label: 'Papír s podpisem' },
  { value: 'email', label: 'E-mail' },
  { value: 'online_form', label: 'Online formulář' },
]

export const FEEDBACK_RECORD_LABELS: Record<keyof typeof RECORD_ACTION_LABELS, string> = {
  ...RECORD_ACTION_LABELS,
  delete: 'Odvolat souhlas a smazat',
}

export type FeedbackFormData = {
  quote: string
  signature: string
  course: string
  // `YYYY-MM-DD`, or '' while empty.
  consent_given_on: string
  consent_form: ConsentForm | null
  consent_confirmed: boolean
}

export type FeedbackField = keyof FeedbackFormData

export type FeedbackFormErrors = Record<string, string>

export const MESSAGES = {
  quote_required: 'Vyplňte citaci.',
  signature_required: 'Na web patří i podpis. Vyplňte ho.',
  course_required: 'Na web patří i název kurzu. Vyplňte ho.',
  date_required: 'Vyplňte datum souhlasu.',
  date_range: 'Datum musí být od roku 2005 do dneška.',
  form_required: 'Vyberte, jak byl souhlas daný.',
  consent_required: 'Bez písemného souhlasu přesně s tímto zněním nejde zpětnou vazbu zveřejnit.',
  consent_for_change:
    'Text se změnil. Potvrďte, že písemný souhlas platí i pro nové znění, jinak ho nejde uložit.',
  control_characters: 'Text obsahuje neviditelné znaky. Napište ho prosím ručně.',
  marker: SERVICE_MESSAGES.marker.cs,
  too_long: LIST_MESSAGES.too_long,
}

export function to_feedback_form(feedback: AdminCourseFeedback | null): FeedbackFormData {
  return {
    quote: feedback?.quote ?? '',
    signature: feedback?.signature ?? '',
    course: feedback?.course ?? '',
    consent_given_on: feedback?.consent_given_on ?? '',
    consent_form: feedback?.consent_form ?? null,
    consent_confirmed: feedback?.consent_confirmed ?? false,
  }
}

const squash = (text: string) => text.trim().split(/\s+/).join(' ')

// Every value as the API stores it: the website shows each text in one paragraph. The consent is
// confirmed only when somebody has ticked it since the last save (`is_newly_confirmed`). A tick that
// was only loaded is left out, so the API decides whether it still holds.
export function to_feedback_request(
  form: FeedbackFormData,
  is_newly_confirmed = false
): FeedbackRequest {
  return {
    quote: squash(form.quote),
    signature: squash(form.signature),
    course: squash(form.course),
    consent_given_on: form.consent_given_on || null,
    consent_form: form.consent_form,
    ...(form.consent_confirmed && !is_newly_confirmed
      ? {}
      : { confirm_consent: form.consent_confirmed }),
  }
}

export function is_feedback_form_dirty(form: FeedbackFormData, saved: FeedbackFormData) {
  return JSON.stringify(to_feedback_request(form)) !== JSON.stringify(to_feedback_request(saved))
}

// Today where the staff are, in the format of the date field.
export function get_today(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// The checks of the API. `is_public` adds what publishing needs, and what every save of a published
// feedback needs too.
export function validate_feedback_form(
  form: FeedbackFormData,
  is_public: boolean,
  today = get_today()
): FeedbackFormErrors {
  const request = to_feedback_request(form)
  const errors: FeedbackFormErrors = {}

  const required = {
    quote: MESSAGES.quote_required,
    signature: MESSAGES.signature_required,
    course: MESSAGES.course_required,
  }
  for (const field of ['quote', 'signature', 'course'] as const) {
    const value = request[field]
    if (value === '') {
      if (is_public || field === 'quote') {
        errors[field] = required[field]
      }
    } else if (count_characters(value) > FEEDBACK_LIMITS[field]) {
      errors[field] = MESSAGES.too_long(FEEDBACK_LIMITS[field])
    } else if (is_public && has_working_text_marker(value)) {
      errors[field] = MESSAGES.marker
    }
  }

  const needs_consent = is_public || form.consent_confirmed
  if (request.consent_given_on === null) {
    if (needs_consent) {
      errors.consent_given_on = MESSAGES.date_required
    }
  } else if (request.consent_given_on < FIRST_CONSENT_DATE || request.consent_given_on > today) {
    errors.consent_given_on = MESSAGES.date_range
  }
  if (request.consent_form === null && needs_consent) {
    errors.consent_form = MESSAGES.form_required
  }
  if (is_public && !form.consent_confirmed) {
    errors.consent_confirmed = MESSAGES.consent_required
  }
  return errors
}

// Every message of persefona-api `internal/coursefeedbacks` that reaches a field, in Czech. The one
// with a number is matched below.
export const FEEDBACK_API_MESSAGES: Record<string, string> = {
  'Quote is required.': MESSAGES.quote_required,
  'Signature is required for publishing.': MESSAGES.signature_required,
  'Course is required for publishing.': MESSAGES.course_required,
  'Date must be in the format YYYY-MM-DD.': MESSAGES.date_required,
  'Date must be between 2005 and today.': MESSAGES.date_range,
  'Date of the consent is required.': MESSAGES.date_required,
  'Form must be paper, email or online_form.': MESSAGES.form_required,
  'Form of the consent is required.': MESSAGES.form_required,
  'Confirm the written consent to exactly this text.': MESSAGES.consent_required,
  'The text changed. Confirm the written consent to the new wording.': MESSAGES.consent_for_change,
  'Remove the working text marker before publishing.': MESSAGES.marker,
  'Must not contain control characters.': MESSAGES.control_characters,
  'Must list every feedback exactly once.':
    'Pořadí se neodeslalo celé. Obnovte stránku a zkuste to znovu.',
}

export function translate_feedback_message(message: string) {
  if (Object.hasOwn(FEEDBACK_API_MESSAGES, message)) {
    return FEEDBACK_API_MESSAGES[message]
  }
  const length = /^Must not exceed (\d+) characters\.$/.exec(message)
  return length ? MESSAGES.too_long(Number(length[1])) : null
}

export function get_feedback_field_errors(error: ApiValidationError): FeedbackFormErrors {
  const errors: FeedbackFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field] ??= translate_feedback_message(message) ?? 'Zkontrolujte tento údaj.'
  }
  return errors
}

const GENERAL_API_MESSAGES: Record<string, string> = {
  'Feedback not found.': 'Zpětná vazba už neexistuje. Mohl ji mezitím smazat někdo jiný.',
  'Invalid feedback ID.': 'Zpětná vazba neexistuje. Odkaz na ni je chybný.',
  'Feedback is already published.':
    'Zpětná vazba už je zveřejněná. Mohl ji mezitím zveřejnit někdo jiný. Obnovte stránku.',
  'Feedback is not published.':
    'Zpětná vazba už na webu není. Mohl ji mezitím stáhnout někdo jiný. Obnovte stránku.',
  'Feedback list changed; reload and try again.':
    'Seznam zpětných vazeb se mezitím změnil. Obnovte stránku a zkuste to znovu.',
}

export function get_feedback_error_message(error: unknown) {
  if (error instanceof ApiError && Object.hasOwn(GENERAL_API_MESSAGES, error.message)) {
    return GENERAL_API_MESSAGES[error.message]
  }
  return get_translation_error_message(error)
}

// For saving an order, which has no field to mark.
export function get_feedback_order_error(error: unknown) {
  return error instanceof ApiValidationError
    ? Object.values(get_feedback_field_errors(error)).join(' ')
    : get_feedback_error_message(error)
}

const SHORT_QUOTE = 80

// Names a feedback in a list. Never use it for the title of a page: that one stays in the history of
// the browser after the consent is withdrawn.
export function shorten_quote(quote: string) {
  const characters = [...quote]
  return characters.length > SHORT_QUOTE
    ? `${characters.slice(0, SHORT_QUOTE).join('').trimEnd()}…`
    : quote
}

export type FeedbackPlace = 'draft' | 'on_website' | 'does_not_fit'

// Where each feedback is when the list has this order: the website takes the first published ones.
export function get_feedback_places(
  feedbacks: Pick<AdminCourseFeedback, 'id' | 'status'>[]
): Map<string, FeedbackPlace> {
  let published = 0
  return new Map(
    feedbacks.map(({ id, status }) => {
      if (status === 'draft') {
        return [id, 'draft']
      }
      published += 1
      return [id, published <= MAX_ON_WEBSITE ? 'on_website' : 'does_not_fit']
    })
  )
}

export const PLACE_LABELS: Record<FeedbackPlace, string> = {
  draft: 'Koncept (na webu není vidět)',
  on_website: 'Na webu',
  does_not_fit: 'Na web se nevejde',
}

export function get_feedback_note(feedback: AdminCourseFeedback | null) {
  if (feedback?.status !== 'published') {
    return 'Na webu není vidět.'
  }
  return feedback.is_on_website
    ? 'Na webu. Změny se tam ukážou, až je uložíte.'
    : `Na web se nevejde, ukazuje jen prvních ${MAX_ON_WEBSITE}. Posuňte ji výš na obrazovce Změnit pořadí.`
}

export function get_feedback_confirmation(
  action: 'unpublish' | 'delete',
  { id, status }: Pick<AdminCourseFeedback, 'id' | 'status'>
): ConfirmationRequest {
  if (action === 'unpublish') {
    return {
      title: 'Stáhnout zpětnou vazbu z webu',
      text: `Stáhnout ji z webu? Je to jen dočasné skrytí: v administraci zůstane i s údaji o souhlasu. Pokud autor souhlas odvolal, použijte „${FEEDBACK_RECORD_LABELS.delete}“.`,
      confirm_label: 'Stáhnout z webu',
    }
  }
  return {
    title: FEEDBACK_RECORD_LABELS.delete,
    text: `Citace, podpis, kurz i údaje o souhlasu se hned smažou z administrace i z webu a nepůjdou obnovit.${status === 'published' ? ' Pro dočasné skrytí použijte „Stáhnout z webu“.' : ''}`,
    confirm_label: FEEDBACK_RECORD_LABELS.delete,
    note: {
      text: 'Potom:',
      items: [
        `V historii změn zůstane jen to, že záznam č. ${id} byl smazán, kdy a kým.`,
        'Odvolání si i s číslem záznamu poznamenejte k dokladu o souhlasu.',
      ],
    },
  }
}
