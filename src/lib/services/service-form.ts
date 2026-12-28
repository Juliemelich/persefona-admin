import { get_reading_words, has_visible_text } from '$lib/articles/reading-minutes'
import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import {
  count_characters,
  is_all_caps,
  is_same_text,
  to_list_items,
  type ListItem,
} from '$lib/courses/course-form'
import type { RECORD_ACTION_LABELS, RecordAction } from '$lib/pages/record-actions'
import {
  TRANSLATION_ACTION_LABELS,
  get_translation_confirmation,
  has_working_draft_marker,
  has_working_text_marker,
} from '$lib/translation/translation'
import type { ServiceRequest } from '../../types/api'
import type { AdminService, ServiceGroup, ServiceTexts } from '../../types/service'
import { MESSAGES, type ServiceFormErrors, type ServiceLanguage } from './service-messages'

// The limits of persefona-api `internal/services`, counted in characters, the same in both languages.
export const SERVICE_LIMITS = {
  title: 80,
  eyebrow: 30,
  description: 400,
  tags: 5,
  tag: 40,
  detail_html: 10_000,
} as const

// The tabs of „Jak pomáháme“, named and ordered as on the website.
export const SERVICE_GROUPS: { value: ServiceGroup; label: string; web_query: string }[] = [
  { value: 'violence', label: 'Zažívám násilí v blízkém vztahu', web_query: '' },
  { value: 'anger', label: 'Nezvládám vztek v blízkých vztazích', web_query: '?sluzba=vztek' },
]

export function get_group_label(group: ServiceGroup) {
  return SERVICE_GROUPS.find(({ value }) => value === group)?.label ?? ''
}

export function get_service_path(group: ServiceGroup, language: ServiceLanguage) {
  if (language === 'en') {
    return `/en/how-we-help${group === 'anger' ? '?service=anger' : ''}`
  }
  return `/jak-pomahame${SERVICE_GROUPS.find(({ value }) => value === group)?.web_query ?? ''}`
}

// `group` stays null until staff choose one: a wrong tab would show a programme for managing anger to
// people experiencing violence. A translation has the group of its service and does not send it.
export type ServiceFormData = Omit<ServiceTexts, 'tags'> & {
  group: ServiceGroup | null
  tags: ListItem[]
}

export type ServiceField = keyof ServiceFormData

// `normalize_html` brings the stored details into the editor's own serialization, so a text nobody
// edited is not a change.
export function to_service_form(
  service: AdminService | null,
  language: ServiceLanguage,
  normalize_html: (html: string) => string = (html) => html
): ServiceFormData {
  const texts = language === 'en' ? service?.translations.en : service
  return {
    group: service?.group ?? null,
    title: texts?.title ?? '',
    eyebrow: texts?.eyebrow ?? '',
    description: texts?.description ?? '',
    tags: to_list_items(texts?.tags ?? []),
    detail_html: texts?.detail_html ? normalize_html(texts.detail_html) : '',
  }
}

const squash = (text: string) => text.trim().split(/\s+/).join(' ')

// Every value as the API stores it. Tags keep their places, blank ones included, so the indexes of
// the API's field errors match the rows of the form.
export function to_texts_request(form: ServiceFormData): ServiceTexts {
  return {
    title: squash(form.title),
    eyebrow: squash(form.eyebrow),
    description: form.description.trim(),
    tags: form.tags.map(({ value }) => squash(value)),
    // An empty editor holds `<p></p>`, which the API stores as no text.
    detail_html: has_visible_text(form.detail_html) ? form.detail_html : '',
  }
}

// Only for a validated form, whose group is chosen.
export function to_service_request(form: ServiceFormData): ServiceRequest {
  return { group: form.group as ServiceGroup, ...to_texts_request(form) }
}

const get_field = (form: ServiceFormData, field: ServiceField) =>
  JSON.stringify({ group: form.group, ...to_texts_request(form) }[field])

const FIELDS: ServiceField[] = ['group', 'title', 'eyebrow', 'description', 'tags', 'detail_html']

export function is_service_form_dirty(form: ServiceFormData, saved: ServiceFormData) {
  return FIELDS.some((field) => get_field(form, field) !== get_field(saved, field))
}

// Follows a service the API returned for a change in the other language. Whatever staff edited here
// and have not saved yet stays.
export function follow_saved_service(
  form: ServiceFormData,
  previous: ServiceFormData,
  next: ServiceFormData
): ServiceFormData {
  const untouched = FIELDS.filter((field) => get_field(form, field) === get_field(previous, field))
  return { ...form, ...Object.fromEntries(untouched.map((field) => [field, next[field]])) }
}

// The checks of the API. `is_public` adds what publishing needs, and what every save of a published
// text needs too. A translation may be saved as a draft without a title.
export function validate_service_form(
  form: ServiceFormData,
  language: ServiceLanguage,
  is_public: boolean
): ServiceFormErrors {
  const request = to_texts_request(form)
  const errors: ServiceFormErrors = {}
  const add = (field: string, message: string) => {
    errors[field] ??= message
  }
  const check_length = (field: string, value: string, limit: number) => {
    if (count_characters(value) > limit) {
      add(field, MESSAGES.too_long(limit))
    }
  }

  if (language === 'cs' && form.group === null) {
    add('group', MESSAGES.group_required)
  }
  if (request.title === '' && (language === 'cs' || is_public)) {
    add('title', MESSAGES.title_required)
  }
  check_length('title', request.title, SERVICE_LIMITS.title)
  if (is_all_caps(request.eyebrow)) {
    add('eyebrow', MESSAGES.eyebrow_all_caps)
  }
  check_length('eyebrow', request.eyebrow, SERVICE_LIMITS.eyebrow)
  check_length('description', request.description, SERVICE_LIMITS.description)
  if (request.tags.length > SERVICE_LIMITS.tags) {
    add('tags', MESSAGES.too_many_tags(SERVICE_LIMITS.tags))
  }
  request.tags.forEach((tag, index) => {
    const field = `tags[${index}]`
    if (tag === '') {
      add(field, MESSAGES.tag_blank)
    } else if (request.tags.slice(0, index).some((earlier) => is_same_text(earlier, tag))) {
      add(field, MESSAGES.tag_duplicate)
    }
    check_length(field, tag, SERVICE_LIMITS.tag)
  })
  if (count_characters(request.detail_html) > SERVICE_LIMITS.detail_html) {
    add('detail_html', MESSAGES.detail_too_long)
  }

  if (is_public) {
    if (request.description === '') {
      add('description', MESSAGES.description_required)
    }
    const has_marker = language === 'cs' ? has_working_text_marker : has_working_draft_marker
    const texts: Record<string, string> = {
      title: request.title,
      eyebrow: request.eyebrow,
      description: request.description,
      ...Object.fromEntries(request.tags.map((tag, index) => [`tags[${index}]`, tag])),
      detail_html: get_reading_words(request.detail_html).join(' '),
    }
    for (const [field, text] of Object.entries(texts)) {
      if (has_marker(text)) {
        add(field, MESSAGES.marker[language])
      }
    }
  }
  return errors
}

export const TRANSLATION_RECORD_LABELS: Record<keyof typeof RECORD_ACTION_LABELS, string> = {
  publish: 'Zveřejnit',
  save_draft: 'Uložit jako koncept',
  save_published: 'Uložit změny',
  unpublish: TRANSLATION_ACTION_LABELS.unpublish,
  delete: TRANSLATION_ACTION_LABELS.delete,
}

// Where the translation can be seen. It is on the website only together with its Czech service.
export function get_translation_note({ status, translations: { en } }: AdminService) {
  if (en.status !== 'published') {
    return 'Na anglické stránce služba není.'
  }
  return status === 'published'
    ? 'Na anglické stránce, pokud je angličtina na webu zapnutá.'
    : 'Překlad je připravený. Na anglické stránce bude, až zveřejníte i českou službu.'
}

// What the website shows once the last published service of a tab is gone.
const EMPTY_TAB_TEXT =
  'V této záložce pak na webu nezůstane žádná služba. Místo karet web ukáže větu, že popis služeb připravujeme, s telefonem a tlačítkem Napsat online.'

export function is_last_in_group(
  service: Pick<AdminService, 'id' | 'group' | 'status'>,
  services: Pick<AdminService, 'id' | 'group' | 'status'>[]
) {
  return (
    service.status === 'published' &&
    !services.some(
      ({ id, group, status }) =>
        id !== service.id && group === service.group && status === 'published'
    )
  )
}

export function get_service_confirmation(
  action: RecordAction,
  service: AdminService,
  { language, is_last }: { language: ServiceLanguage; is_last: boolean }
): ConfirmationRequest | null {
  if (action !== 'unpublish' && action !== 'delete') {
    return null
  }
  if (language === 'en') {
    return get_translation_confirmation(action)
  }
  const empty_tab = is_last ? ` ${EMPTY_TAB_TEXT}` : ''
  const has_english = service.translations.en.status === 'published'
  return action === 'unpublish'
    ? {
        title: 'Stáhnout službu z webu',
        text: `Stáhnout službu „${service.title}“ z webu?${has_english ? ' Zmizí i z anglické stránky.' : ''} Vrátí se mezi koncepty.${empty_tab}`,
        confirm_label: 'Stáhnout z webu',
      }
    : {
        title: 'Smazat službu',
        text: `Smazat službu „${service.title}“? Zmizí z administrace i z webu, i s anglickým překladem, a nepůjde obnovit.${empty_tab}`,
        confirm_label: 'Smazat',
      }
}
