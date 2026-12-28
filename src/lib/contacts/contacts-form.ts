import { MESSAGES as ABOUT_MESSAGES, get_base_field, get_visible_text } from '$lib/about/about-form'
import { has_visible_text } from '$lib/articles/reading-minutes'
import { count_characters } from '$lib/courses/course-form'
import type { ApiValidationError } from '$lib/errors'
import { next_key } from '$lib/repeatable/repeatable'
import { RICHTEXT_API_MESSAGES } from '$lib/richtext-messages'
import { WORKING_TEXT_MESSAGE, has_working_text_marker } from '$lib/translation/translation'
import type { PatchContactsPageRequest } from '../../types/api'
import type { AdminContactsPage, OfficeHours } from '../../types/contacts-page'

// The limits of persefona-api `contactspage/validation.go`, counted in characters.
export const CONTACTS_LIMITS = {
  office_hours: 14,
  office_note: 300,
  html: 20000,
  text: 5000,
} as const

export const DAYS = [
  { value: 1, label: 'pondělí' },
  { value: 2, label: 'úterý' },
  { value: 3, label: 'středa' },
  { value: 4, label: 'čtvrtek' },
  { value: 5, label: 'pátek' },
  { value: 6, label: 'sobota' },
  { value: 7, label: 'neděle' },
] as const

// `key` keeps the fields of a row, focus included, with their values while rows are removed.
export type OfficeHoursItem = OfficeHours & { key: number }

export type ContactsFormData = {
  office_hours: OfficeHoursItem[]
  office_note: string
  directions_html: string
  outreach_html: string
}

// Messages keyed by the API's field path, such as `office_note` or `office_hours[1].opens_at`.
export type ContactsFormErrors = Record<string, string>

// `normalize_html` brings the stored texts into the editor's own serialization, so a text nobody
// edited does not count as changed.
export function to_contacts_form_data(
  page: AdminContactsPage,
  normalize_html: (html: string) => string = (html) => html
): ContactsFormData {
  return {
    office_hours: page.office_hours.map((item) => ({ key: next_key(), ...item })),
    office_note: page.office_note,
    directions_html: normalize_html(page.directions_html),
    outreach_html: normalize_html(page.outreach_html),
  }
}

// A new row continues the week with the times of the row before, as most days are alike. After
// Sunday it starts without times, so it never repeats a day that is already there unnoticed.
export function create_office_hours(items: OfficeHoursItem[]): OfficeHoursItem {
  const last = items.at(-1)
  if (!last) {
    return { key: next_key(), day: 1, opens_at: '', closes_at: '' }
  }
  return last.day < 7
    ? { key: next_key(), day: last.day + 1, opens_at: last.opens_at, closes_at: last.closes_at }
    : { key: next_key(), day: 7, opens_at: '', closes_at: '' }
}

function to_office_hours(items: OfficeHoursItem[]): OfficeHours[] {
  return items.map(({ day, opens_at, closes_at }) => ({ day, opens_at, closes_at }))
}

// The order the API stores, so rows entered in another order are not a change by themselves.
function sort_office_hours(hours: OfficeHours[]) {
  return [...hours].sort((a, b) => a.day - b.day || a.opens_at.localeCompare(b.opens_at))
}

// An empty editor holds "<p></p>", which the API stores as an empty text.
export function to_html(html: string) {
  return has_visible_text(html) ? html.trim() : ''
}

// Only what differs from the saved page. The hours always go whole and in the order of the form, so
// the indexes in the API's errors are those of its rows.
export function to_contacts_patch(
  form: ContactsFormData,
  saved: ContactsFormData
): PatchContactsPageRequest {
  const request: PatchContactsPageRequest = {}
  const hours = to_office_hours(form.office_hours)
  if (
    JSON.stringify(sort_office_hours(hours)) !==
    JSON.stringify(sort_office_hours(to_office_hours(saved.office_hours)))
  ) {
    request.office_hours = hours
  }
  if (form.office_note.trim() !== saved.office_note.trim()) {
    request.office_note = form.office_note.trim()
  }
  for (const field of ['directions_html', 'outreach_html'] as const) {
    if (to_html(form[field]) !== to_html(saved[field])) {
      request[field] = to_html(form[field])
    }
  }
  return request
}

export function is_contacts_form_dirty(form: ContactsFormData, saved: ContactsFormData) {
  return Object.keys(to_contacts_patch(form, saved)).length > 0
}

export const MESSAGES = {
  day: 'Vyberte den.',
  time: 'Zadejte čas, např. 9:00.',
  closes_after: 'Konec musí být později než začátek.',
  overlap: 'Překrývá se s jinými hodinami stejného dne.',
  too_many_hours: (limit: number) =>
    `Řádků může být nejvýše ${limit}. Další přidat nejde, některé odeberte.`,
  html_too_long:
    'Text je i s formátováním příliš dlouhý. Zkraťte ho nebo ubírejte tučné písmo a odkazy.',
  too_long: ABOUT_MESSAGES.too_long,
  not_null: ABOUT_MESSAGES.not_null,
}

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/

// Shared with the translation: the length checks of one formatted text.
export function get_html_error(html: string): string | null {
  const text = to_html(html)
  if (count_characters(text) > CONTACTS_LIMITS.html) {
    return MESSAGES.html_too_long
  }
  if (count_characters(get_visible_text(text)) > CONTACTS_LIMITS.text) {
    return MESSAGES.too_long(CONTACTS_LIMITS.text)
  }
  return null
}

export function get_note_error(note: string): string | null {
  return count_characters(note.trim()) > CONTACTS_LIMITS.office_note
    ? MESSAGES.too_long(CONTACTS_LIMITS.office_note)
    : null
}

// The checks of the API, so most mistakes show before anything is sent. Every part may be empty.
export function validate_contacts_form(form: ContactsFormData): ContactsFormErrors {
  const errors: ContactsFormErrors = {}

  if (form.office_hours.length > CONTACTS_LIMITS.office_hours) {
    errors.office_hours = MESSAGES.too_many_hours(CONTACTS_LIMITS.office_hours)
  }
  const valid: OfficeHours[] = []
  form.office_hours.forEach((item, index) => {
    const prefix = `office_hours[${index}]`
    const has_day = DAYS.some(({ value }) => value === item.day)
    const opens = TIME_PATTERN.test(item.opens_at)
    const closes = TIME_PATTERN.test(item.closes_at)
    if (!has_day) {
      errors[`${prefix}.day`] = MESSAGES.day
    }
    if (!opens) {
      errors[`${prefix}.opens_at`] = MESSAGES.time
    }
    if (!closes) {
      errors[`${prefix}.closes_at`] = MESSAGES.time
    }
    if (opens && closes && item.closes_at <= item.opens_at) {
      errors[`${prefix}.closes_at`] = MESSAGES.closes_after
      return
    }
    if (!has_day || !opens || !closes) {
      return
    }
    // Reported at the later row, like the API; intervals that only touch are fine.
    if (
      valid.some(
        (other) =>
          other.day === item.day &&
          item.opens_at < other.closes_at &&
          other.opens_at < item.closes_at
      )
    ) {
      errors[`${prefix}.opens_at`] = MESSAGES.overlap
    }
    valid.push(item)
  })

  const note_error =
    get_note_error(form.office_note) ??
    (has_working_text_marker(form.office_note) ? WORKING_TEXT_MESSAGE : null)
  if (note_error) {
    errors.office_note = note_error
  }
  for (const field of ['directions_html', 'outreach_html'] as const) {
    const error =
      get_html_error(form[field]) ??
      (has_working_text_marker(get_visible_text(form[field])) ? WORKING_TEXT_MESSAGE : null)
    if (error) {
      errors[field] = error
    }
  }
  return errors
}

// The API's field messages (`contactspage/validation.go`), worded in English. The admin never shows
// them as they are: an unknown one gets its field's general text below.
const API_MESSAGES: Record<string, string> = {
  ...RICHTEXT_API_MESSAGES,
  'Must not be null.': MESSAGES.not_null,
  'Remove the working text marker before publishing.': WORKING_TEXT_MESSAGE,
  'Day must be between 1 and 7.': MESSAGES.day,
  'Time must be in the HH:MM format.': MESSAGES.time,
  'Closing time must be after opening time.': MESSAGES.closes_after,
  'Overlaps another interval of the same day.': MESSAGES.overlap,
}

const API_FALLBACK_MESSAGES: Record<string, string> = {
  office_hours: 'Zkontrolujte úřední hodiny.',
  office_note: 'Zkontrolujte poznámku.',
  directions_html: 'Zkontrolujte popis cesty.',
  outreach_html: 'Zkontrolujte text o terénních službách.',
}

export function translate_contacts_message(field: string, message: string) {
  if (API_MESSAGES[message]) {
    return API_MESSAGES[message]
  }
  if (/^Must not exceed \d+ characters of HTML\.$/.test(message)) {
    return MESSAGES.html_too_long
  }
  const too_long = message.match(/^Must not exceed (\d+) characters\.$/)
  if (too_long) {
    return MESSAGES.too_long(Number(too_long[1]))
  }
  const too_many = message.match(/^Must not contain more than (\d+) items\.$/)
  if (too_many) {
    return MESSAGES.too_many_hours(Number(too_many[1]))
  }
  return API_FALLBACK_MESSAGES[get_base_field(field)] ?? 'Zkontrolujte údaje stránky.'
}

export function get_server_field_errors(error: ApiValidationError): ContactsFormErrors {
  const errors: ContactsFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field] ??= translate_contacts_message(field, message)
  }
  return errors
}
