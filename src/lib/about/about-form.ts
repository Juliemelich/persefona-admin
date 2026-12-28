import type { ApiValidationError } from '$lib/errors'
import { next_key } from '$lib/repeatable/repeatable'
import { has_visible_text } from '$lib/articles/reading-minutes'
import { count_characters } from '$lib/courses/course-form'
import { RICHTEXT_API_MESSAGES } from '$lib/richtext-messages'
import { WORKING_TEXT_MESSAGE, has_working_text_marker } from '$lib/translation/translation'
import type { AboutPageStat, AdminAboutPage } from '../../types/about-page'
import type { PatchAboutPageRequest } from '../../types/api'

// The limits of persefona-api `aboutpage/validation.go`, counted in characters like Go's
// `utf8.RuneCountInString`. Eight figures fill two rows of the website grid; a longer value
// overflows its column.
export const ABOUT_LIMITS = {
  text_html: 20000,
  text: 6000,
  stats_items: 8,
  stat_value: 12,
  stat_label: 120,
  photo_alt: 300,
  first_year: 1990,
} as const

const NBSP = '\u00a0'

// `key` keeps a figure's fields, focus included, with its values while figures move or are removed.
export type StatItem = { key: number; value: string; label: string }

export type AboutFormData = {
  text_html: string
  // What the number field holds: a number, or null (Svelte gives undefined) when it is empty or not
  // a number.
  stats_year: number | null | undefined
  stats: StatItem[]
  photo_alt: string
}

// Messages keyed by the API's field path, such as `text_html`, `stats[1].label` or `stats`.
export type AboutFormErrors = Record<string, string>

// The latest year the API accepts: next year, so the figures of a closing year can go in early.
export function get_last_year(now = new Date()) {
  return now.getFullYear() + 1
}

// The API trims a value and turns a plain space between two digits into a non-breaking one, the
// Czech thousands separator. Applied here too, so a value counts as changed only when the API would
// store something else.
export function normalize_stat_value(value: string) {
  const characters = [...value.trim()]
  for (let index = 1; index < characters.length - 1; index++) {
    if (
      characters[index] === ' ' &&
      /\d/.test(characters[index - 1]) &&
      /\d/.test(characters[index + 1])
    ) {
      characters[index] = NBSP
    }
  }
  return characters.join('')
}

// `normalize_html` brings the stored text into the editor's own serialization, so a text nobody
// edited does not count as changed.
export function to_about_form_data(
  page: AdminAboutPage,
  normalize_html: (html: string) => string = (html) => html
): AboutFormData {
  return {
    text_html: normalize_html(page.text_html),
    stats_year: page.stats_year,
    stats: page.stats.map((stat) => ({ key: next_key(), ...stat })),
    photo_alt: page.photo_alt,
  }
}

function to_stats(items: StatItem[]): AboutPageStat[] {
  return items.map(({ value, label }) => ({
    value: normalize_stat_value(value),
    label: label.trim(),
  }))
}

function to_year(year: AboutFormData['stats_year']) {
  return typeof year === 'number' && !Number.isNaN(year) ? year : null
}

// Only what differs from the saved page, as the API changes only the fields it gets. An emptied year
// is sent as null, which clears it. The figures always go whole.
export function to_about_patch(form: AboutFormData, saved: AboutFormData): PatchAboutPageRequest {
  const request: PatchAboutPageRequest = {}
  if (form.text_html.trim() !== saved.text_html.trim()) {
    request.text_html = form.text_html.trim()
  }
  if (to_year(form.stats_year) !== to_year(saved.stats_year)) {
    request.stats_year = to_year(form.stats_year)
  }
  const stats = to_stats(form.stats)
  if (JSON.stringify(stats) !== JSON.stringify(to_stats(saved.stats))) {
    request.stats = stats
  }
  if (form.photo_alt.trim() !== saved.photo_alt.trim()) {
    request.photo_alt = form.photo_alt.trim()
  }
  return request
}

export function is_about_form_dirty(form: AboutFormData, saved: AboutFormData) {
  return Object.keys(to_about_patch(form, saved)).length > 0
}

// Czech plural of a count: 1 znak, 2-4 znaky, 5 and more znaků.
function plural(count: number, one: string, few: string, many: string) {
  if (count === 1) {
    return one
  }
  return count >= 2 && count <= 4 ? few : many
}

export const MESSAGES = {
  text_required: 'Napište text o organizaci.',
  text_html_too_long:
    'Text je i s formátováním příliš dlouhý. Zkraťte ho nebo ubírejte tučné písmo a odkazy.',
  year_required: 'Zadejte rok, ke kterému čísla patří.',
  year_range: (first: number, last: number) => `Zadejte rok od ${first} do ${last}.`,
  value_required: 'Zadejte číslo.',
  value_characters: 'Použijte jen číslice, mezery a znaky , . % + –.',
  value_digit: 'Číslo musí obsahovat aspoň jednu číslici.',
  label_required: 'Zadejte popisek.',
  label_duplicate: 'Stejný popisek už je u čísla výš.',
  alt_required: 'Popište fotku. Bez popisu ji web nemůže zobrazit.',
  not_null: 'Pole nejde vymazat. Vyplňte ho.',
  too_long: (limit: number) =>
    `Může mít nejvýše ${limit} ${plural(limit, 'znak', 'znaky', 'znaků')}.`,
  too_many_stats: (limit: number) =>
    `Čísel může být nejvýše ${limit}. Další přidat nejde, některé odeberte.`,
}

// Two labels are the same for the API when these are equal: letter case and runs of spaces do not make
// them different.
export function normalize_label(label: string) {
  return label.trim().split(/\s+/).join(' ').toLowerCase()
}

function is_same_text(a: string, b: string) {
  return normalize_label(a) === normalize_label(b)
}

export function get_visible_text(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  return (template.content.textContent ?? '').trim()
}

// The checks of the API, so most mistakes show before anything is sent. `has_photo` makes the alt
// required, as the stored photo always needs one.
export function validate_about_form(
  form: AboutFormData,
  has_photo: boolean,
  last_year = get_last_year()
): AboutFormErrors {
  const errors: AboutFormErrors = {}
  const add = (field: string, message: string) => {
    errors[field] ??= message
  }

  const text = form.text_html.trim()
  if (!has_visible_text(text)) {
    add('text_html', MESSAGES.text_required)
  } else if (count_characters(text) > ABOUT_LIMITS.text_html) {
    add('text_html', MESSAGES.text_html_too_long)
  } else if (count_characters(get_visible_text(text)) > ABOUT_LIMITS.text) {
    add('text_html', MESSAGES.too_long(ABOUT_LIMITS.text))
  } else if (has_working_text_marker(get_visible_text(text))) {
    add('text_html', WORKING_TEXT_MESSAGE)
  }

  const year = to_year(form.stats_year)
  if (year === null && form.stats.length > 0) {
    add('stats_year', MESSAGES.year_required)
  } else if (
    year !== null &&
    (!Number.isInteger(year) || year < ABOUT_LIMITS.first_year || year > last_year)
  ) {
    add('stats_year', MESSAGES.year_range(ABOUT_LIMITS.first_year, last_year))
  }

  if (form.stats.length > ABOUT_LIMITS.stats_items) {
    add('stats', MESSAGES.too_many_stats(ABOUT_LIMITS.stats_items))
  }
  const stats = to_stats(form.stats)
  stats.forEach(({ value, label }, index) => {
    const prefix = `stats[${index}]`
    if (value === '') {
      add(`${prefix}.value`, MESSAGES.value_required)
    } else if (!/^[0-9 \u00a0,.%+–]+$/.test(value)) {
      add(`${prefix}.value`, MESSAGES.value_characters)
    } else if (!/\d/.test(value)) {
      add(`${prefix}.value`, MESSAGES.value_digit)
    } else if (count_characters(value) > ABOUT_LIMITS.stat_value) {
      add(`${prefix}.value`, MESSAGES.too_long(ABOUT_LIMITS.stat_value))
    }

    if (label === '') {
      add(`${prefix}.label`, MESSAGES.label_required)
    } else if (count_characters(label) > ABOUT_LIMITS.stat_label) {
      add(`${prefix}.label`, MESSAGES.too_long(ABOUT_LIMITS.stat_label))
    } else if (stats.slice(0, index).some((earlier) => is_same_text(earlier.label, label))) {
      add(`${prefix}.label`, MESSAGES.label_duplicate)
    } else if (has_working_text_marker(label)) {
      add(`${prefix}.label`, WORKING_TEXT_MESSAGE)
    }
  })

  const alt = form.photo_alt.trim()
  if (count_characters(alt) > ABOUT_LIMITS.photo_alt) {
    add('photo_alt', MESSAGES.too_long(ABOUT_LIMITS.photo_alt))
  } else if (alt === '' && has_photo) {
    add('photo_alt', MESSAGES.alt_required)
  } else if (has_working_text_marker(alt)) {
    add('photo_alt', WORKING_TEXT_MESSAGE)
  }

  return errors
}

// The API's field messages (`aboutpage/validation.go`), worded in English. The admin never shows
// them as they are: an unknown one gets its field's general text below.
const API_MESSAGES: Record<string, string> = {
  ...RICHTEXT_API_MESSAGES,
  'Text is required.': MESSAGES.text_required,
  'Year is required when there are figures.': MESSAGES.year_required,
  'Value is required.': MESSAGES.value_required,
  'Use only digits, spaces and the characters , . % + –.': MESSAGES.value_characters,
  'Value must contain a digit.': MESSAGES.value_digit,
  'Label is required.': MESSAGES.label_required,
  'Duplicate item.': MESSAGES.label_duplicate,
  'Alt text is required for the photo.': MESSAGES.alt_required,
  'Must not be null.': MESSAGES.not_null,
  'Remove the working text marker before publishing.': WORKING_TEXT_MESSAGE,
}

const API_FALLBACK_MESSAGES: Record<string, string> = {
  text_html: 'Zkontrolujte text o organizaci.',
  stats_year: 'Zkontrolujte rok.',
  stats: 'Zkontrolujte čísla.',
  photo_alt: 'Zkontrolujte popis fotky.',
}

// `stats[2].label` belongs to `stats`.
export function get_base_field(field: string) {
  return field.replace(/\[.*$/, '')
}

export function translate_api_message(field: string, message: string) {
  const known = API_MESSAGES[message]
  if (known) {
    return known
  }

  if (/^Must not exceed \d+ characters of HTML\.$/.test(message)) {
    return MESSAGES.text_html_too_long
  }
  const too_long = message.match(/^Must not exceed (\d+) characters\.$/)
  if (too_long) {
    return MESSAGES.too_long(Number(too_long[1]))
  }
  const too_many = message.match(/^Must not contain more than (\d+) items\.$/)
  if (too_many) {
    return MESSAGES.too_many_stats(Number(too_many[1]))
  }
  const year_range = message.match(/^Year must be between (\d+) and (\d+)\.$/)
  if (year_range) {
    return MESSAGES.year_range(Number(year_range[1]), Number(year_range[2]))
  }

  return API_FALLBACK_MESSAGES[get_base_field(field)] ?? 'Zkontrolujte údaje stránky.'
}

export function get_server_field_errors(error: ApiValidationError): AboutFormErrors {
  const errors: AboutFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field] ??= translate_api_message(field, message)
  }
  return errors
}

// Drops the messages of one field, and of its items too.
export function without_field_errors(errors: AboutFormErrors, field: string) {
  return Object.fromEntries(
    Object.entries(errors).filter(([name]) => get_base_field(name) !== field && name !== field)
  )
}
