import type { ApiValidationError } from '$lib/errors'
import { API_MARKER_MESSAGE, TRANSLATION_MESSAGES } from '$lib/translation/translation'
import type { CourseRequest } from '../../types/api'
import type { AdminCourse } from '../../types/course'
import { next_key } from '$lib/repeatable/repeatable'

// The limits of persefona-api `courses/validation.go`, counted in characters like Go's
// `utf8.RuneCountInString`. Title, field, lead, hours, tags and block numbers follow the layout of
// the website: a short title keeps the helpline in the detail header in view on a phone.
export const COURSE_LIMITS = {
  title: 120,
  field: 60,
  lead: 300,
  hours: 60,
  detail_lead: 10000,
  lektor: 2000,
  meta_items: 6,
  meta_item: 60,
  list_items: 50,
  list_item: 1000,
  program_blocks: 50,
  program_no: 4,
  program_title: 300,
  program_text: 5000,
} as const

// `key` keeps a row's elements, focus included, with its text while rows move or are removed.
export type ListItem = { key: number; value: string }
export type ProgramItem = { key: number; no: string; title: string; text: string }

export type ListField = 'meta' | 'for_whom' | 'outcome'

export type CourseFormData = {
  title: string
  field: string
  lead: string
  hours: string
  meta: ListItem[]
  detail_lead: string
  for_whom: ListItem[]
  outcome: ListItem[]
  program: ProgramItem[]
  lektor: string
}

// Messages keyed by the API's field path, such as `title`, `meta[1]`, `program[0].no` or
// `program` for the program as a whole. A field without a message has no key.
export type CourseFormErrors = Record<string, string>

export function to_list_items(values: string[]): ListItem[] {
  return values.map((value) => ({ key: next_key(), value }))
}

export function to_course_form_data(course: AdminCourse | null): CourseFormData {
  return {
    title: course?.title ?? '',
    field: course?.field ?? '',
    lead: course?.lead ?? '',
    hours: course?.hours ?? '',
    meta: to_list_items(course?.meta ?? []),
    detail_lead: course?.detail_lead ?? '',
    for_whom: to_list_items(course?.for_whom ?? []),
    outcome: to_list_items(course?.outcome ?? []),
    program: (course?.program ?? []).map((block) => ({ key: next_key(), ...block })),
    lektor: course?.lektor ?? '',
  }
}

// Every value trimmed, as the API stores it. Items keep their places, blank ones included, so the
// indexes of the API's field errors match the rows of the form.
export function to_course_request(form: CourseFormData): CourseRequest {
  const list = (items: ListItem[]) => items.map(({ value }) => value.trim())

  return {
    title: form.title.trim(),
    field: form.field.trim(),
    lead: form.lead.trim(),
    hours: form.hours.trim(),
    meta: list(form.meta),
    detail_lead: form.detail_lead.trim(),
    for_whom: list(form.for_whom),
    outcome: list(form.outcome),
    program: form.program.map(({ no, title, text }) => ({
      no: no.trim(),
      title: title.trim(),
      text: text.trim(),
    })),
    lektor: form.lektor.trim(),
  }
}

// Whether saving the form would change what the server holds. Spaces around a value do not count,
// as the API trims them anyway.
export function is_course_form_dirty(form: CourseFormData, saved: AdminCourse | null) {
  return (
    JSON.stringify(to_course_request(form)) !==
    JSON.stringify(to_course_request(to_course_form_data(saved)))
  )
}

export function count_characters(text: string) {
  return [...text].length
}

// Czech plural of a count: 1 znak, 2-4 znaky, 5 and more znaků.
function plural(count: number, one: string, few: string, many: string) {
  if (count === 1) {
    return one
  }
  return count >= 2 && count <= 4 ? few : many
}

export const MESSAGES = {
  title_required: 'Zadejte název kurzu.',
  field_all_caps: 'Pište běžně, ne velkými písmeny. Velká písmena doplní web.',
  item_blank: 'Vyplňte položku, nebo ji odeberte.',
  item_duplicate: 'Stejná položka už je v seznamu výš.',
  meta_repeats_hours: 'Rozsah sem nepište, na webu se ukáže jako první štítek sám.',
  block_no_required: 'Zadejte číslo bloku.',
  block_no_duplicate: 'Blok se stejným číslem už je v programu výš.',
  block_title_required: 'Zadejte název bloku.',
  too_long: (limit: number) =>
    `Může mít nejvýše ${limit} ${plural(limit, 'znak', 'znaky', 'znaků')}.`,
  too_many_items: (limit: number) =>
    `Seznam může mít nejvýše ${limit} ${plural(limit, 'položku', 'položky', 'položek')}.`,
  too_many_blocks: (limit: number) =>
    `Program může mít nejvýše ${limit} ${plural(limit, 'blok', 'bloky', 'bloků')}.`,
}

// What publishing needs, by field: the texts every card and detail on the website shows, and at
// least one program block.
export const PUBLISH_REQUIRED_MESSAGES: Record<string, string> = {
  title: MESSAGES.title_required,
  field: 'Před zveřejněním vyplňte obor.',
  lead: 'Před zveřejněním vyplňte větu do karty.',
  hours: 'Před zveřejněním vyplňte rozsah.',
  detail_lead: 'Před zveřejněním vyplňte anotaci.',
  lektor: 'Před zveřejněním vyplňte lektorky.',
  program: 'Před zveřejněním přidejte do programu aspoň jeden blok.',
}

// Compares two items like the API: letter case and runs of spaces do not make them different.
export function is_same_text(a: string, b: string) {
  const normalise = (text: string) => text.trim().split(/\s+/).join(' ').toLowerCase()
  return normalise(a) === normalise(b)
}

// A field of at least four letters, all of them capitals. Short abbreviations such as „PR“ pass.
export function is_all_caps(text: string) {
  const letters = [...text].filter((character) => /\p{L}/u.test(character)).length
  return letters >= 4 && text.toUpperCase() === text && text.toLowerCase() !== text
}

// The checks of the API, so most mistakes show before anything is sent. With `for_publish` it also
// asks for what publishing needs; that applies when publishing and to every save of a published
// course.
export function validate_course_form(form: CourseFormData, for_publish: boolean): CourseFormErrors {
  const request = to_course_request(form)
  const errors: CourseFormErrors = {}
  const add = (field: string, message: string) => {
    errors[field] ??= message
  }
  const check_length = (field: string, value: string, limit: number) => {
    if (count_characters(value) > limit) {
      add(field, MESSAGES.too_long(limit))
    }
  }
  const check_list = (field: ListField, max_items: number, max_item_length: number) => {
    const items = request[field]
    if (items.length > max_items) {
      add(field, MESSAGES.too_many_items(max_items))
    }
    items.forEach((item, index) => {
      const name = `${field}[${index}]`
      if (item === '') {
        add(name, MESSAGES.item_blank)
      } else if (items.slice(0, index).some((earlier) => is_same_text(earlier, item))) {
        add(name, MESSAGES.item_duplicate)
      }
      check_length(name, item, max_item_length)
    })
  }

  if (request.title === '') {
    add('title', MESSAGES.title_required)
  }
  check_length('title', request.title, COURSE_LIMITS.title)
  if (is_all_caps(request.field)) {
    add('field', MESSAGES.field_all_caps)
  }
  check_length('field', request.field, COURSE_LIMITS.field)
  check_length('lead', request.lead, COURSE_LIMITS.lead)
  check_length('hours', request.hours, COURSE_LIMITS.hours)

  check_list('meta', COURSE_LIMITS.meta_items, COURSE_LIMITS.meta_item)
  if (request.hours !== '') {
    request.meta.forEach((item, index) => {
      if (is_same_text(item, request.hours)) {
        // Replaces a duplicate message: repeating the extent is the mistake to explain.
        errors[`meta[${index}]`] = MESSAGES.meta_repeats_hours
      }
    })
  }

  check_length('detail_lead', request.detail_lead, COURSE_LIMITS.detail_lead)
  check_list('for_whom', COURSE_LIMITS.list_items, COURSE_LIMITS.list_item)
  check_list('outcome', COURSE_LIMITS.list_items, COURSE_LIMITS.list_item)

  if (request.program.length > COURSE_LIMITS.program_blocks) {
    add('program', MESSAGES.too_many_blocks(COURSE_LIMITS.program_blocks))
  }
  request.program.forEach((block, index) => {
    const prefix = `program[${index}]`
    if (block.no === '') {
      add(`${prefix}.no`, MESSAGES.block_no_required)
    } else if (
      request.program.slice(0, index).some((earlier) => is_same_text(earlier.no, block.no))
    ) {
      add(`${prefix}.no`, MESSAGES.block_no_duplicate)
    }
    check_length(`${prefix}.no`, block.no, COURSE_LIMITS.program_no)
    if (block.title === '') {
      add(`${prefix}.title`, MESSAGES.block_title_required)
    }
    check_length(`${prefix}.title`, block.title, COURSE_LIMITS.program_title)
    check_length(`${prefix}.text`, block.text, COURSE_LIMITS.program_text)
  })

  check_length('lektor', request.lektor, COURSE_LIMITS.lektor)

  if (for_publish) {
    for (const field of ['title', 'field', 'lead', 'hours', 'detail_lead', 'lektor'] as const) {
      if (request[field] === '') {
        add(field, PUBLISH_REQUIRED_MESSAGES[field])
      }
    }
    if (request.program.length === 0) {
      add('program', PUBLISH_REQUIRED_MESSAGES.program)
    }
  }

  return errors
}

// The API's field messages (`courses/validation.go`), worded in English. The admin never shows them
// as they are: an unknown one gets its field's general text below.
const API_MESSAGES: Record<string, string> = {
  [API_MARKER_MESSAGE]: TRANSLATION_MESSAGES.marker,
  'Title is required.': MESSAGES.title_required,
  'Write the field in normal case; the website capitalises it.': MESSAGES.field_all_caps,
  'Item must not be blank.': MESSAGES.item_blank,
  'Must not repeat hours.': MESSAGES.meta_repeats_hours,
  'Block number is required.': MESSAGES.block_no_required,
  'Block title is required.': MESSAGES.block_title_required,
  'At least one program block is required for publishing.': PUBLISH_REQUIRED_MESSAGES.program,
}

const API_FALLBACK_MESSAGES: Record<string, string> = {
  title: 'Zkontrolujte název.',
  field: 'Zkontrolujte obor.',
  lead: 'Zkontrolujte větu do karty.',
  hours: 'Zkontrolujte rozsah.',
  meta: 'Zkontrolujte štítek.',
  detail_lead: 'Zkontrolujte anotaci.',
  for_whom: 'Zkontrolujte položku.',
  outcome: 'Zkontrolujte položku.',
  program: 'Zkontrolujte blok programu.',
  lektor: 'Zkontrolujte text o lektorkách.',
}

// `meta[2]` and `program[0].title` belong to `meta` and `program`.
function get_base_field(field: string) {
  return field.replace(/\[.*$/, '')
}

export function translate_api_message(field: string, message: string) {
  const known = API_MESSAGES[message]
  if (known) {
    return known
  }
  if (message === 'Duplicate item.') {
    return field.endsWith('.no') ? MESSAGES.block_no_duplicate : MESSAGES.item_duplicate
  }

  const too_long = message.match(/^Must not exceed (\d+) characters\.$/)
  if (too_long) {
    return MESSAGES.too_long(Number(too_long[1]))
  }
  const too_many_items = message.match(/^Must not contain more than (\d+) items\.$/)
  if (too_many_items) {
    return MESSAGES.too_many_items(Number(too_many_items[1]))
  }
  const too_many_blocks = message.match(/^Must not contain more than (\d+) blocks\.$/)
  if (too_many_blocks) {
    return MESSAGES.too_many_blocks(Number(too_many_blocks[1]))
  }
  if (/ is required for publishing\.$/.test(message) && PUBLISH_REQUIRED_MESSAGES[field]) {
    return PUBLISH_REQUIRED_MESSAGES[field]
  }

  return API_FALLBACK_MESSAGES[get_base_field(field)] ?? 'Zkontrolujte údaje kurzu.'
}

export function get_server_field_errors(error: ApiValidationError): CourseFormErrors {
  const errors: CourseFormErrors = {}
  for (const { field, message } of error.errors) {
    errors[field] ??= translate_api_message(field, message)
  }
  return errors
}

// Drops the messages of one field, and of its items and blocks too.
export function without_field_errors(errors: CourseFormErrors, field: string) {
  return Object.fromEntries(
    Object.entries(errors).filter(([name]) => get_base_field(name) !== field && name !== field)
  )
}
