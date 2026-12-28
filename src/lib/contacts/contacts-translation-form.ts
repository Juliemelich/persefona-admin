import { get_visible_text } from '$lib/about/about-form'
import { ApiError, type ApiValidationError } from '$lib/errors'
import {
  TRANSLATION_MESSAGES,
  get_translation_error_message,
  has_working_draft_marker,
  translate_translation_message,
} from '$lib/translation/translation'
import type { PutContactsPageTranslationRequest } from '../../types/api'
import type { AdminContactsPage } from '../../types/contacts-page'
import {
  get_html_error,
  get_note_error,
  to_html,
  translate_contacts_message,
  type ContactsFormErrors,
} from './contacts-form'

export type ContactsTranslationFormData = {
  office_note: string
  directions_html: string
  outreach_html: string
}

const FIELDS = ['office_note', 'directions_html', 'outreach_html'] as const

export const NO_TEXT_MESSAGE =
  'Překlad nemá žádný text. Vyplňte a uložte aspoň jeden, nebo překlad smažte.'

// `normalize_html` brings the stored texts into the editor's own serialization, see `contacts-form.ts`.
export function to_contacts_translation_form(
  page: AdminContactsPage,
  normalize_html: (html: string) => string = (html) => html
): ContactsTranslationFormData {
  const { office_note, directions_html, outreach_html } = page.translations.en
  return {
    office_note,
    directions_html: normalize_html(directions_html),
    outreach_html: normalize_html(outreach_html),
  }
}

export function to_contacts_translation_request(
  form: ContactsTranslationFormData
): PutContactsPageTranslationRequest {
  return {
    office_note: form.office_note.trim(),
    directions_html: to_html(form.directions_html),
    outreach_html: to_html(form.outreach_html),
  }
}

export function is_contacts_translation_dirty(
  form: ContactsTranslationFormData,
  saved: ContactsTranslationFormData
) {
  const request = to_contacts_translation_request(form)
  const stored = to_contacts_translation_request(saved)
  return FIELDS.some((field) => request[field] !== stored[field])
}

// Follows a page the API returned for a change in the Czech tab. Whatever staff edited here and have
// not saved yet stays.
export function follow_saved_translation(
  form: ContactsTranslationFormData,
  previous: ContactsTranslationFormData,
  next: ContactsTranslationFormData
): ContactsTranslationFormData {
  const pick = (field: (typeof FIELDS)[number]) =>
    form[field] === previous[field] ? next[field] : form[field]
  return {
    office_note: pick('office_note'),
    directions_html: pick('directions_html'),
    outreach_html: pick('outreach_html'),
  }
}

// A public translation needs at least one text; the website leaves the missing ones out.
export function has_translation_text(form: ContactsTranslationFormData) {
  const request = to_contacts_translation_request(form)
  return FIELDS.some((field) => request[field] !== '')
}

// The field checks of the API. `is_public` adds what publishing needs, and what every save of a
// published translation needs too.
export function validate_contacts_translation(
  form: ContactsTranslationFormData,
  is_public: boolean
): ContactsFormErrors {
  const errors: ContactsFormErrors = {}
  for (const field of FIELDS) {
    const is_note = field === 'office_note'
    const length_error = is_note ? get_note_error(form[field]) : get_html_error(form[field])
    const text = is_note ? form[field] : get_visible_text(form[field])
    if (length_error) {
      errors[field] = length_error
    } else if (is_public && has_working_draft_marker(text)) {
      errors[field] = TRANSLATION_MESSAGES.marker
    }
  }
  return errors
}

export function get_translation_field_errors(error: ApiValidationError): ContactsFormErrors {
  const errors: ContactsFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field] ??=
      translate_translation_message(message) ?? translate_contacts_message(field, message)
  }
  return errors
}

export function get_contacts_translation_error(error: unknown) {
  if (error instanceof ApiError && error.message === 'Translation has no text.') {
    return NO_TEXT_MESSAGE
  }
  return get_translation_error_message(error)
}
