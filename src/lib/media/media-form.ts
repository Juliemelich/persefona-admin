import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { count_characters, MESSAGES as LIST_MESSAGES } from '$lib/courses/course-form'
import { ApiError, type ApiValidationError } from '$lib/errors'
import { get_today } from '$lib/feedbacks/feedback-form'
import { RECORD_ACTION_LABELS } from '$lib/pages/record-actions'
import { MESSAGES as SERVICE_MESSAGES } from '$lib/services/service-messages'
import {
  get_translation_error_message,
  has_working_text_marker,
} from '$lib/translation/translation'
import type { MediaItemRequest } from '../../types/api'
import type { AdminMediaItem } from '../../types/media'

// The limits of persefona-api `internal/mediaitems`, counted in characters.
export const MEDIA_LIMITS = { outlet: 60, title: 200, kind: 30, url: 2000 } as const

// Catches typing errors only, as in the API.
export const FIRST_MEDIA_DATE = '2005-01-01'

// `date` is `YYYY-MM-DD`, or '' while empty.
export type MediaFormData = MediaItemRequest

export type MediaField = keyof MediaFormData

export type MediaFormErrors = Record<string, string>

export const MESSAGES = {
  url_required: 'Vložte odkaz.',
  url_scheme: 'Odkaz musí začínat https://.',
  url_invalid: 'Odkaz nemá správný tvar. Zkopírujte ho celý z adresního řádku prohlížeče.',
  url_taken: 'Tento odkaz už v seznamu je.',
  outlet_required: 'Vyplňte název média.',
  title_required: 'Vyplňte titulek.',
  date_required: 'Vyplňte datum vydání.',
  date_range: 'Datum musí být od roku 2005 do dneška.',
  kind_required: 'Vyplňte druh.',
  control_characters: 'Text obsahuje neviditelné znaky. Napište ho prosím ručně.',
  marker: SERVICE_MESSAGES.marker.cs,
  too_long: LIST_MESSAGES.too_long,
}

export function to_media_form(item: AdminMediaItem | null): MediaFormData {
  return {
    url: item?.url ?? '',
    outlet: item?.outlet ?? '',
    title: item?.title ?? '',
    date: item?.date ?? '',
    kind: item?.kind ?? '',
  }
}

const squash = (text: string) => text.trim().split(/\s+/).join(' ')

// Every value as the API stores it: the website shows each text in one line.
export function to_media_request(form: MediaFormData): MediaItemRequest {
  return {
    outlet: squash(form.outlet),
    title: squash(form.title),
    date: form.date,
    kind: squash(form.kind),
    url: form.url.trim(),
  }
}

export function is_media_form_dirty(form: MediaFormData, saved: MediaFormData) {
  return JSON.stringify(to_media_request(form)) !== JSON.stringify(to_media_request(saved))
}

const DOMAIN_LABEL = /^(?!-)[\p{L}\p{Nd}-]{1,63}(?<!-)$/u

// The API's check of the address, or '' when it passes. A plain domain name only: no user name in
// front of it, port or IP address. „Vyzkoušet odkaz“ opens nothing that does not pass here.
export function get_media_url_error(value: string) {
  const url = value.trim()
  if (url === '') {
    return MESSAGES.url_required
  }
  if (count_characters(url) > MEDIA_LIMITS.url) {
    return MESSAGES.too_long(MEDIA_LIMITS.url)
  }
  if (!/^https:\/\//i.test(url)) {
    return MESSAGES.url_scheme
  }
  const [, host, rest] = /^https:\/\/([^/?#]*)(.*)$/is.exec(url) ?? ['', '', '']
  const labels = host.split('.')
  const is_domain =
    labels.length >= 2 &&
    host.length <= 253 &&
    labels.every((label) => DOMAIN_LABEL.test(label)) &&
    /\p{L}/u.test(labels[labels.length - 1])
  return is_domain && !/[\s\\\p{Cc}]/u.test(rest) && URL.canParse(url) ? '' : MESSAGES.url_invalid
}

// The checks of the API. A draft needs every field too; `is_public` adds only that nothing is marked
// as a working text.
export function validate_media_form(
  form: MediaFormData,
  is_public: boolean,
  today = get_today()
): MediaFormErrors {
  const request = to_media_request(form)
  const errors: MediaFormErrors = {}

  const url_error = get_media_url_error(request.url)
  if (url_error) {
    errors.url = url_error
  }
  for (const field of ['outlet', 'title', 'kind'] as const) {
    const value = request[field]
    if (value === '') {
      errors[field] = MESSAGES[`${field}_required`]
    } else if (count_characters(value) > MEDIA_LIMITS[field]) {
      errors[field] = MESSAGES.too_long(MEDIA_LIMITS[field])
    } else if (is_public && has_working_text_marker(value)) {
      errors[field] = MESSAGES.marker
    }
  }
  if (request.date === '') {
    errors.date = MESSAGES.date_required
  } else if (request.date < FIRST_MEDIA_DATE || request.date > today) {
    errors.date = MESSAGES.date_range
  }
  return errors
}

// Every message of persefona-api `internal/mediaitems` that reaches a field, in Czech. The one with
// a number is matched below.
export const MEDIA_API_MESSAGES: Record<string, string> = {
  'Address is required.': MESSAGES.url_required,
  'Address must start with https://.': MESSAGES.url_scheme,
  'Address is not valid.': MESSAGES.url_invalid,
  'This address is already in the list.': MESSAGES.url_taken,
  'Outlet is required.': MESSAGES.outlet_required,
  'Title is required.': MESSAGES.title_required,
  'Kind is required.': MESSAGES.kind_required,
  'Date is required.': MESSAGES.date_required,
  'Date must be in the format YYYY-MM-DD.': MESSAGES.date_required,
  'Date must be between 2005 and today.': MESSAGES.date_range,
  'Must not contain control characters.': MESSAGES.control_characters,
  'Remove the working text marker before publishing.': MESSAGES.marker,
}

export function translate_media_message(message: string) {
  if (Object.hasOwn(MEDIA_API_MESSAGES, message)) {
    return MEDIA_API_MESSAGES[message]
  }
  const length = /^Must not exceed (\d+) characters\.$/.exec(message)
  return length ? MESSAGES.too_long(Number(length[1])) : null
}

export function get_media_field_errors(error: ApiValidationError): MediaFormErrors {
  const errors: MediaFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field] ??= translate_media_message(message) ?? 'Zkontrolujte tento údaj.'
  }
  return errors
}

const GENERAL_API_MESSAGES: Record<string, string> = {
  'Item not found.': 'Mediální výstup už neexistuje. Mohl ho mezitím smazat někdo jiný.',
  'Invalid item ID.': 'Mediální výstup neexistuje. Odkaz na něj je chybný.',
  'Item is already published.':
    'Mediální výstup už je zveřejněný. Mohl ho mezitím zveřejnit někdo jiný. Obnovte stránku.',
  'Item is not published.':
    'Mediální výstup už na webu není. Mohl ho mezitím stáhnout někdo jiný. Obnovte stránku.',
}

export function get_media_error_message(error: unknown) {
  if (error instanceof ApiError && Object.hasOwn(GENERAL_API_MESSAGES, error.message)) {
    return GENERAL_API_MESSAGES[error.message]
  }
  return get_translation_error_message(error)
}

type ItemStatus = Pick<AdminMediaItem, 'id' | 'status'>

// Whether the website shows no other item than this one.
export function is_last_published(item: ItemStatus, items: ItemStatus[]) {
  return (
    item.status === 'published' &&
    !items.some(({ id, status }) => id !== item.id && status === 'published')
  )
}

const EMPTY_SECTION_TEXT =
  'Je to poslední zveřejněný výstup, z webu proto zmizí celá část „Mluvíme o tom i jinde“.'

export function get_media_confirmation(
  action: 'unpublish' | 'delete',
  { title, status }: Pick<AdminMediaItem, 'title' | 'status'>,
  is_last: boolean
): ConfirmationRequest {
  const empty_section = is_last ? ` ${EMPTY_SECTION_TEXT}` : ''
  return action === 'unpublish'
    ? {
        title: 'Stáhnout mediální výstup z webu',
        text: `Stáhnout „${title}“ z webu? Vrátí se mezi koncepty.${empty_section}`,
        confirm_label: RECORD_ACTION_LABELS.unpublish,
      }
    : {
        title: 'Smazat mediální výstup',
        text: `Smazat „${title}“? Zmizí z administrace${status === 'published' ? ' i z webu' : ''} a nepůjde obnovit.${empty_section}`,
        confirm_label: RECORD_ACTION_LABELS.delete,
      }
}
