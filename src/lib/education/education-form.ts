import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { count_characters, is_same_text, MESSAGES as LIST_MESSAGES } from '$lib/courses/course-form'
import { ApiError, ApiValidationError } from '$lib/errors'
import { next_key } from '$lib/repeatable/repeatable'
import { MESSAGES as SERVICE_MESSAGES } from '$lib/services/service-messages'
import {
  get_translation_error_message,
  has_working_text_marker,
} from '$lib/translation/translation'
import type { PatchEducationPageRequest } from '../../types/api'
import type { AdminEducationPage } from '../../types/education'

// The limits of persefona-api `internal/educationpage`, counted in characters.
export const EDUCATION_LIMITS = { steps: 8, title: 60, text: 400, photo_alt: 300 } as const

export type StepItem = { key: number; title: string; text: string }

export type EducationFormData = { steps: StepItem[]; photo_alt: string }

// Keyed as the API names the fields: `steps`, `steps[1].text`, `photo_alt`.
export type EducationFormErrors = Record<string, string>

export const MESSAGES = {
  title_required: 'Vyplňte název položky.',
  title_duplicate: 'Stejný název už má jiná položka. Změňte ho.',
  text_required: 'Vyplňte text položky.',
  alt_required: 'Popište, co je na fotce.',
  alt_without_photo: 'Popis jde uložit jen s fotkou. Nejdřív fotku nahrajte.',
  content_needed: 'Není co zveřejnit. Přidejte aspoň jednu položku nebo fotku.',
  content_published:
    'Zveřejněná stránka musí mít aspoň jednu položku nebo fotku. Pokud nemá být vidět nic, stáhněte ji z webu.',
  marker: SERVICE_MESSAGES.marker.cs,
  too_long: LIST_MESSAGES.too_long,
  too_many: LIST_MESSAGES.too_many_items,
}

export function to_education_form(page: AdminEducationPage): EducationFormData {
  return {
    steps: page.steps.map(({ title, text }) => ({ key: next_key(), title, text })),
    photo_alt: page.photo_alt,
  }
}

const squash = (text: string) => text.trim().split(/\s+/).join(' ')

// Every value as the API stores it.
const to_steps = (form: EducationFormData) =>
  form.steps.map(({ title, text }) => ({ title: squash(title), text: text.trim() }))

// Only what differs from the saved page. The description of a photo that is not uploaded yet is left
// out: it is sent with the photo.
export function to_education_patch(
  form: EducationFormData,
  page: AdminEducationPage
): PatchEducationPageRequest {
  const request: PatchEducationPageRequest = {}
  const steps = to_steps(form)
  if (
    JSON.stringify(steps) !== JSON.stringify(page.steps.map(({ title, text }) => ({ title, text })))
  ) {
    request.steps = steps
  }
  if (page.photo_url !== null && form.photo_alt.trim() !== page.photo_alt) {
    request.photo_alt = form.photo_alt.trim()
  }
  return request
}

export function get_photo_alt_error(alt: string, is_public: boolean) {
  const text = alt.trim()
  if (text === '') {
    return MESSAGES.alt_required
  }
  if (count_characters(text) > EDUCATION_LIMITS.photo_alt) {
    return MESSAGES.too_long(EDUCATION_LIMITS.photo_alt)
  }
  return is_public && has_working_text_marker(text) ? MESSAGES.marker : ''
}

// The checks of the API. `is_public` adds what publishing needs, and what every save of a published
// page needs too.
export function validate_education_form(
  form: EducationFormData,
  {
    has_photo,
    is_public,
    is_published,
  }: Record<'has_photo' | 'is_public' | 'is_published', boolean>
): EducationFormErrors {
  const errors: EducationFormErrors = {}
  const steps = to_steps(form)

  if (steps.length > EDUCATION_LIMITS.steps) {
    errors.steps = MESSAGES.too_many(EDUCATION_LIMITS.steps)
  } else if (is_public && steps.length === 0 && !has_photo) {
    errors.steps = is_published ? MESSAGES.content_published : MESSAGES.content_needed
  }
  steps.forEach(({ title, text }, index) => {
    const check = (field: 'title' | 'text', value: string, required: string) => {
      const limit = EDUCATION_LIMITS[field]
      const error =
        value === ''
          ? required
          : count_characters(value) > limit
            ? MESSAGES.too_long(limit)
            : is_public && has_working_text_marker(value)
              ? MESSAGES.marker
              : ''
      if (error) {
        errors[`steps[${index}].${field}`] = error
      }
    }
    check('title', title, MESSAGES.title_required)
    if (title && steps.slice(0, index).some((earlier) => is_same_text(earlier.title, title))) {
      errors[`steps[${index}].title`] ??= MESSAGES.title_duplicate
    }
    check('text', text, MESSAGES.text_required)
  })
  if (has_photo) {
    const error = get_photo_alt_error(form.photo_alt, is_public)
    if (error) {
      errors.photo_alt = error
    }
  }
  return errors
}

// Every message of persefona-api `internal/educationpage` that reaches a field of the form, in Czech.
// Those with a number are matched below; those about the photo file belong to `about-photo.ts`.
export const EDUCATION_API_MESSAGES: Record<string, string> = {
  'Must not be null.': 'Údaj se nepodařilo uložit. Obnovte stránku a zkuste to znovu.',
  'Title is required.': MESSAGES.title_required,
  'Text is required.': MESSAGES.text_required,
  'Duplicate title.': MESSAGES.title_duplicate,
  'Alt text is required for the photo.': MESSAGES.alt_required,
  'Alt text can be saved only with a photo.': MESSAGES.alt_without_photo,
  'Add at least one item or a photo before publishing.': MESSAGES.content_needed,
  'A published page needs at least one item or a photo.': MESSAGES.content_published,
  'Remove the working text marker before publishing.': MESSAGES.marker,
}

export function translate_education_message(message: string) {
  if (Object.hasOwn(EDUCATION_API_MESSAGES, message)) {
    return EDUCATION_API_MESSAGES[message]
  }
  const length = /^Must not exceed (\d+) characters\.$/.exec(message)
  if (length) {
    return MESSAGES.too_long(Number(length[1]))
  }
  const items = /^Must not contain more than (\d+) items\.$/.exec(message)
  return items ? MESSAGES.too_many(Number(items[1])) : null
}

export function get_education_field_errors(error: ApiValidationError): EducationFormErrors {
  const errors: EducationFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field] ??= translate_education_message(message) ?? 'Zkontrolujte tento údaj.'
  }
  return errors
}

const GENERAL_API_MESSAGES: Record<string, string> = {
  'Education page is already published.':
    'Stránka už je na webu. Mohl ji mezitím zveřejnit někdo jiný. Obnovte stránku.',
  'Education page is not published.':
    'Stránka už na webu není. Mohl ji mezitím stáhnout někdo jiný. Obnovte stránku.',
}

export function get_education_error_message(error: unknown) {
  if (error instanceof ApiError && Object.hasOwn(GENERAL_API_MESSAGES, error.message)) {
    return GENERAL_API_MESSAGES[error.message]
  }
  return get_translation_error_message(error)
}

export const UNPUBLISH_CONFIRMATION: ConfirmationRequest = {
  title: 'Stáhnout z webu',
  text: 'Stáhnout z webu fotku a část Jak kurzy probíhají? Tady zůstanou jako koncept. Kurzy, dokumenty a zpětné vazby se nezmění.',
  confirm_label: 'Stáhnout z webu',
}

export function get_photo_removal_confirmation(is_published: boolean): ConfirmationRequest {
  return {
    title: 'Odstranit fotku z kurzu',
    text: `Odstranit fotku i s jejím popisem?${is_published ? ' Z webu zmizí hned.' : ''} Nepůjde obnovit.`,
    confirm_label: 'Odstranit fotku',
  }
}
