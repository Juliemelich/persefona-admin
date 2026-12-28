import type { ApiValidationError } from '$lib/errors'
import { has_visible_text } from '$lib/articles/reading-minutes'
import { count_characters } from '$lib/courses/course-form'
import { RICHTEXT_API_MESSAGES } from '$lib/richtext-messages'
import {
  TRANSLATION_MESSAGES,
  has_working_draft_marker,
  translate_translation_message,
} from '$lib/translation/translation'
import type { AboutPageStatLabel, AdminAboutPage } from '../../types/about-page'
import type { PutAboutPageTranslationRequest } from '../../types/api'
import {
  ABOUT_LIMITS,
  MESSAGES as ABOUT_MESSAGES,
  get_base_field,
  get_visible_text,
  normalize_label,
  type AboutFormErrors,
} from './about-form'

export type AboutTranslationFormData = {
  text_html: string
  // One translated label per Czech figure, in the order of the page.
  stats_labels: AboutPageStatLabel[]
  photo_alt: string
}

export const MESSAGES = {
  text_required: 'Napište anglický text.',
  label_duplicate: 'Stejný anglický popisek už je u čísla výš.',
  label_unknown:
    'Český popisek tohoto čísla se mezitím změnil. Zkopírujte si neuložené texty a obnovte stránku.',
}

// `normalize_html` brings the stored text into the editor's own serialization, see `about-form.ts`.
export function to_about_translation_form(
  page: AdminAboutPage,
  normalize_html: (html: string) => string = (html) => html
): AboutTranslationFormData {
  const translation = page.translations.en
  const labels = new Map(
    translation.stats_labels.map(({ source_label, label }) => [
      normalize_label(source_label),
      label,
    ])
  )
  return {
    text_html: normalize_html(translation.text_html),
    stats_labels: page.stats.map((stat) => ({
      source_label: stat.label,
      label: labels.get(normalize_label(stat.label)) ?? '',
    })),
    photo_alt: translation.photo_alt,
  }
}

// Stored labels whose Czech figure was renamed or removed. The next save drops them, so staff see
// them first and can copy a text that still fits.
export function get_orphaned_labels(page: AdminAboutPage) {
  const current = new Set(page.stats.map((stat) => normalize_label(stat.label)))
  return page.translations.en.stats_labels.filter(
    ({ source_label }) => !current.has(normalize_label(source_label))
  )
}

export function to_about_translation_request(
  form: AboutTranslationFormData
): PutAboutPageTranslationRequest {
  return {
    // An empty editor holds "<p></p>".
    text_html: has_visible_text(form.text_html) ? form.text_html.trim() : '',
    stats_labels: form.stats_labels.map(({ source_label, label }) => ({
      source_label,
      label: label.trim(),
    })),
    photo_alt: form.photo_alt.trim(),
  }
}

export function is_about_translation_dirty(
  form: AboutTranslationFormData,
  saved: AboutTranslationFormData
) {
  return (
    JSON.stringify(to_about_translation_request(form)) !==
    JSON.stringify(to_about_translation_request(saved))
  )
}

// Follows a page the API returned for another change, such as a new Czech label or a new photo, which
// empties the English alt. Whatever staff edited here and have not saved yet stays.
export function follow_saved_translation(
  form: AboutTranslationFormData,
  previous: AboutTranslationFormData,
  next: AboutTranslationFormData
): AboutTranslationFormData {
  const find_label = (labels: AboutPageStatLabel[], source: string) =>
    labels.find((item) => normalize_label(item.source_label) === normalize_label(source))?.label
  return {
    text_html: form.text_html === previous.text_html ? next.text_html : form.text_html,
    stats_labels: next.stats_labels.map(({ source_label, label }) => {
      const edited = find_label(form.stats_labels, source_label)
      const is_edited =
        edited !== undefined && edited !== find_label(previous.stats_labels, source_label)
      return { source_label, label: is_edited ? edited : label }
    }),
    photo_alt: form.photo_alt === previous.photo_alt ? next.photo_alt : form.photo_alt,
  }
}

// The checks of the API. A draft may be incomplete; `is_public` adds what publishing needs, and what
// every save of a published translation needs too.
export function validate_about_translation(
  form: AboutTranslationFormData,
  is_public: boolean
): AboutFormErrors {
  const errors: AboutFormErrors = {}
  const add = (field: string, message: string) => {
    errors[field] ??= message
  }
  const { text_html, stats_labels, photo_alt } = to_about_translation_request(form)
  const text = get_visible_text(text_html)

  if (count_characters(text_html) > ABOUT_LIMITS.text_html) {
    add('text_html', ABOUT_MESSAGES.text_html_too_long)
  } else if (count_characters(text) > ABOUT_LIMITS.text) {
    add('text_html', ABOUT_MESSAGES.too_long(ABOUT_LIMITS.text))
  }
  stats_labels.forEach(({ label }, index) => {
    const field = `stats_labels[${index}].label`
    if (count_characters(label) > ABOUT_LIMITS.stat_label) {
      add(field, ABOUT_MESSAGES.too_long(ABOUT_LIMITS.stat_label))
    } else if (
      label !== '' &&
      stats_labels
        .slice(0, index)
        .some((earlier) => normalize_label(earlier.label) === normalize_label(label))
    ) {
      add(field, MESSAGES.label_duplicate)
    }
  })
  if (count_characters(photo_alt) > ABOUT_LIMITS.photo_alt) {
    add('photo_alt', ABOUT_MESSAGES.too_long(ABOUT_LIMITS.photo_alt))
  }

  if (is_public) {
    if (text === '') {
      add('text_html', MESSAGES.text_required)
    }
    if (has_working_draft_marker(text)) {
      add('text_html', TRANSLATION_MESSAGES.marker)
    }
    stats_labels.forEach(({ label }, index) => {
      if (has_working_draft_marker(label)) {
        add(`stats_labels[${index}].label`, TRANSLATION_MESSAGES.marker)
      }
    })
    if (has_working_draft_marker(photo_alt)) {
      add('photo_alt', TRANSLATION_MESSAGES.marker)
    }
  }
  return errors
}

const API_MESSAGES: Record<string, string> = {
  ...RICHTEXT_API_MESSAGES,
  'Text is required.': MESSAGES.text_required,
  'Duplicate item.': MESSAGES.label_duplicate,
  'Unknown figure label.': MESSAGES.label_unknown,
}

const API_FALLBACK_MESSAGES: Record<string, string> = {
  text_html: 'Zkontrolujte anglický text.',
  stats_labels: 'Zkontrolujte anglické popisky čísel.',
  photo_alt: 'Zkontrolujte anglický popis fotky.',
}

export function translate_about_translation_message(field: string, message: string) {
  const known = translate_translation_message(message) ?? API_MESSAGES[message]
  if (known) {
    return known
  }
  if (/^Must not exceed \d+ characters of HTML\.$/.test(message)) {
    return ABOUT_MESSAGES.text_html_too_long
  }
  const too_long = message.match(/^Must not exceed (\d+) characters\.$/)
  if (too_long) {
    return ABOUT_MESSAGES.too_long(Number(too_long[1]))
  }
  const too_many = message.match(/^Must not contain more than (\d+) items\.$/)
  if (too_many) {
    return ABOUT_MESSAGES.too_many_stats(Number(too_many[1]))
  }
  return API_FALLBACK_MESSAGES[get_base_field(field)] ?? 'Zkontrolujte údaje překladu.'
}

// A problem with `source_label` has no field of its own, so it shows at the label it belongs to.
export function get_translation_field_errors(error: ApiValidationError): AboutFormErrors {
  const errors: AboutFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field.replace(/\.source_label$/, '.label')] ??= translate_about_translation_message(
      field,
      message
    )
  }
  return errors
}
