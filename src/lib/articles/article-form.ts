import type { ApiValidationError } from '$lib/errors'
import type { ArticleRequest } from '../../types/api'
import { has_visible_text } from './reading-minutes'

// The limits of persefona-api `prepareTranslation`, counted in characters like Go's
// `utf8.RuneCountInString`.
const MAX_TITLE_LENGTH = 300
const MAX_PEREX_LENGTH = 2000
const MAX_READING_MINUTES = 2147483647

// The reading time stays text while it is edited, so an empty or partial value can be shown and
// reported instead of being coerced to a number.
export type ArticleFormData = {
  title: string
  perex: string
  content_html: string
  reading_minutes: string
  cover_image_alt: string
}

export type ArticleFormErrors = Record<keyof ArticleFormData, string>

const MESSAGES = {
  title_required: 'Zadejte název.',
  title_too_long: `Název může mít nejvýše ${MAX_TITLE_LENGTH} znaků.`,
  perex_required: 'Zadejte perex.',
  perex_too_long: `Perex může mít nejvýše ${MAX_PEREX_LENGTH} znaků.`,
  content_required: 'Napište obsah článku.',
  reading_minutes_required: 'Zadejte dobu čtení.',
  reading_minutes_not_integer: 'Doba čtení musí být celé číslo minut.',
  reading_minutes_too_small: 'Doba čtení musí být alespoň 1 minuta.',
  reading_minutes_too_large: 'Doba čtení je příliš dlouhá.',
  cover_image_alt_required: 'Před publikováním popište obrázek pro čtenáře, kteří ho neuvidí.',
}

// The API's field messages, as `prepareTranslation` words them.
const API_MESSAGES: Record<string, string> = {
  'Title is required.': MESSAGES.title_required,
  'Title must not exceed 300 characters.': MESSAGES.title_too_long,
  'Perex must not exceed 2000 characters.': MESSAGES.perex_too_long,
  'Reading minutes must be greater than 0.': MESSAGES.reading_minutes_too_small,
  'Reading minutes is too large.': MESSAGES.reading_minutes_too_large,
}

function count_characters(text: string) {
  return [...text].length
}

function validate_reading_minutes(value: string) {
  const trimmed = value.trim()
  if (trimmed === '') {
    return MESSAGES.reading_minutes_required
  }
  if (!/^\d+$/.test(trimmed)) {
    return MESSAGES.reading_minutes_not_integer
  }

  const minutes = Number(trimmed)
  if (minutes < 1) {
    return MESSAGES.reading_minutes_too_small
  }
  if (minutes > MAX_READING_MINUTES) {
    return MESSAGES.reading_minutes_too_large
  }
  return ''
}

// Title, perex and content are required for every save, not only for publishing. The cover alt
// text is not: a draft may be saved without it, see get_cover_alt_error.
export function validate_article_form(form: ArticleFormData): ArticleFormErrors {
  const title = form.title.trim()
  const perex = form.perex.trim()

  return {
    title:
      title === ''
        ? MESSAGES.title_required
        : count_characters(title) > MAX_TITLE_LENGTH
          ? MESSAGES.title_too_long
          : '',
    perex:
      perex === ''
        ? MESSAGES.perex_required
        : count_characters(perex) > MAX_PEREX_LENGTH
          ? MESSAGES.perex_too_long
          : '',
    content_html: has_visible_text(form.content_html) ? '' : MESSAGES.content_required,
    reading_minutes: validate_reading_minutes(form.reading_minutes),
    cover_image_alt: '',
  }
}

export function is_article_form_valid(errors: ArticleFormErrors) {
  return Object.values(errors).every((error) => error === '')
}

// An article with a cover is published only together with a description of it.
export function get_cover_alt_error(form: ArticleFormData, has_cover: boolean) {
  return has_cover && form.cover_image_alt.trim() === '' ? MESSAGES.cover_image_alt_required : ''
}

// The API generates the slug, so none is sent.
export function to_article_request(form: ArticleFormData): ArticleRequest {
  return {
    title: form.title.trim(),
    perex: form.perex.trim(),
    content_html: form.content_html,
    reading_minutes: Number(form.reading_minutes.trim()),
    cover_image_alt: form.cover_image_alt.trim(),
  }
}

export function get_server_field_errors(error: ApiValidationError): ArticleFormErrors {
  const errors: ArticleFormErrors = {
    title: '',
    perex: '',
    content_html: '',
    reading_minutes: '',
    cover_image_alt: '',
  }
  for (const { field, message } of error.errors) {
    if (field in errors) {
      errors[field as keyof ArticleFormErrors] = API_MESSAGES[message] ?? message
    }
  }
  return errors
}
