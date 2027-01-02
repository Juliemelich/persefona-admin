import type { ApiValidationError } from '$lib/errors'
import { RICHTEXT_API_MESSAGES } from '$lib/richtext-messages'
import { API_MARKER_MESSAGE, TRANSLATION_MESSAGES } from '$lib/translation/translation'
import type { ArticleRequest } from '../../types/api'
import { has_visible_text } from './reading-minutes'

// The limits of persefona-api `prepareTranslation`, counted in characters like Go's
// `utf8.RuneCountInString`.
const MAX_TITLE_LENGTH = 300
const MAX_PEREX_LENGTH = 2000

// No reading time: the API computes it from the content on every write.
export type ArticleFormData = {
  title: string
  perex: string
  content_html: string
  cover_image_alt: string
}

export type ArticleFormErrors = Record<keyof ArticleFormData, string>

const MESSAGES = {
  title_required: 'Zadejte název.',
  title_too_long: `Název může mít nejvýše ${MAX_TITLE_LENGTH} znaků.`,
  perex_required: 'Zadejte perex.',
  perex_too_long: `Perex může mít nejvýše ${MAX_PEREX_LENGTH} znaků.`,
  content_required: 'Napište obsah článku.',
  cover_image_alt_required: 'Před zveřejněním popište obrázek pro čtenáře, kteří ho neuvidí.',
}

// The API's field messages (articles `service.go` and `cover.go`), worded in English. The admin never
// shows them as they are: an unknown one gets its field's general text below.
const API_MESSAGES: Record<string, string> = {
  ...RICHTEXT_API_MESSAGES,
  [API_MARKER_MESSAGE]: TRANSLATION_MESSAGES.marker,
  'Title is required.': MESSAGES.title_required,
  'Title is required for publishing.': MESSAGES.title_required,
  'Title must not exceed 300 characters.': MESSAGES.title_too_long,
  'Perex is required for publishing.': MESSAGES.perex_required,
  'Perex must not exceed 2000 characters.': MESSAGES.perex_too_long,
  'Content is required for publishing.': MESSAGES.content_required,
  'Cover image alt text is required for publishing an article with a cover image.':
    MESSAGES.cover_image_alt_required,
  'Cover image alt text is required while a published article has a cover image.':
    MESSAGES.cover_image_alt_required,
}

const API_FALLBACK_MESSAGES: ArticleFormErrors = {
  title: 'Zkontrolujte název.',
  perex: 'Zkontrolujte perex.',
  content_html: 'Zkontrolujte obsah článku.',
  cover_image_alt: 'Zkontrolujte popis obrázku.',
}

function count_characters(text: string) {
  return [...text].length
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

// The API generates the slug and computes the reading time, so neither is sent.
export function to_article_request(form: ArticleFormData): ArticleRequest {
  return {
    title: form.title.trim(),
    perex: form.perex.trim(),
    content_html: form.content_html,
    cover_image_alt: form.cover_image_alt.trim(),
  }
}

export function get_server_field_errors(error: ApiValidationError): ArticleFormErrors {
  const errors: ArticleFormErrors = {
    title: '',
    perex: '',
    content_html: '',
    cover_image_alt: '',
  }
  for (const { field, message } of error.errors) {
    if (field in errors) {
      const key = field as keyof ArticleFormErrors
      errors[key] = API_MESSAGES[message] ?? API_FALLBACK_MESSAGES[key]
    }
  }
  return errors
}
