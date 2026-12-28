import { describe, expect, it } from 'vitest'
import { UNSTABLE_HTML_MESSAGE } from '$lib/richtext-messages'
import { ApiValidationError } from '$lib/errors'
import { TRANSLATION_MESSAGES } from '$lib/translation/translation'
import type { AdminAboutPage, AdminAboutPageTranslation } from '../../types/about-page'
import { MESSAGES as ABOUT_MESSAGES } from './about-form'
import {
  MESSAGES,
  follow_saved_translation,
  get_orphaned_labels,
  get_translation_field_errors,
  is_about_translation_dirty,
  to_about_translation_form,
  to_about_translation_request,
  translate_about_translation_message,
  validate_about_translation,
  type AboutTranslationFormData,
} from './about-translation-form'

// Runs in the browser project: the visible text is read through the DOM.

function make_page(en: Partial<AdminAboutPageTranslation> = {}): AdminAboutPage {
  return {
    text_html: '<p>Text</p>',
    stats_year: 2020,
    stats: [
      { value: '458', label: 'klientů' },
      { value: '105', label: 'konzultací' },
    ],
    photo_url: null,
    photo_url_large: null,
    photo_alt: '',
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    translations: {
      en: {
        status: 'draft',
        is_outdated: false,
        text_html: '<p>English</p>',
        stats_labels: [
          { source_label: 'KONZULTACÍ', label: 'consultations' },
          { source_label: 'zmizelý', label: 'gone' },
        ],
        photo_alt: 'Room',
        published_at: null,
        created_at: '2026-01-02T03:04:05Z',
        updated_at: '2026-01-02T03:04:05Z',
        ...en,
      },
    },
  }
}

const make_form = (overrides: Partial<AboutTranslationFormData> = {}) => ({
  ...to_about_translation_form(make_page()),
  ...overrides,
})
const labels = (...values: string[]) =>
  values.map((label, index) => ({ source_label: `údaj ${index}`, label }))

describe('to_about_translation_form', () => {
  it('pairs labels with the current figures and sets the rest aside', () => {
    expect(make_form().stats_labels).toEqual([
      { source_label: 'klientů', label: '' },
      { source_label: 'konzultací', label: 'consultations' },
    ])
    expect(get_orphaned_labels(make_page())).toEqual([{ source_label: 'zmizelý', label: 'gone' }])
  })
})

describe('to_about_translation_request', () => {
  it('trims the texts and sends an empty editor as an empty text', () => {
    const form = make_form({
      text_html: '<p></p>',
      photo_alt: ' Room ',
      stats_labels: labels(' a '),
    })
    expect(to_about_translation_request(form)).toEqual({
      text_html: '',
      photo_alt: 'Room',
      stats_labels: labels('a'),
    })
  })

  it('does not count an empty editor or outer spaces as a change', () => {
    const saved = make_form({ text_html: '' })
    expect(is_about_translation_dirty(make_form({ text_html: '<p></p>' }), saved)).toBe(false)
    expect(is_about_translation_dirty({ ...saved, photo_alt: 'Room ' }, saved)).toBe(false)
    expect(is_about_translation_dirty({ ...saved, photo_alt: 'New' }, saved)).toBe(true)
  })
})

describe('follow_saved_translation', () => {
  it('takes over what the server changed and keeps unsaved edits', () => {
    const previous = make_form()
    const form = make_form({ text_html: '<p>Edited</p>' })
    const next: AboutTranslationFormData = {
      text_html: '<p>English</p>',
      stats_labels: [
        { source_label: 'konzultací', label: 'consultations' },
        { source_label: 'nový', label: '' },
      ],
      photo_alt: '',
    }
    expect(follow_saved_translation(form, previous, next)).toEqual({
      ...next,
      text_html: '<p>Edited</p>',
    })

    form.stats_labels = [form.stats_labels[0], { source_label: 'konzultací', label: 'sessions' }]
    expect(follow_saved_translation(form, previous, next).stats_labels[0].label).toBe('sessions')
  })
})

describe('validate_about_translation', () => {
  it('lets a draft be empty or marked, a public translation not', () => {
    const empty = make_form({ text_html: '' })
    expect(validate_about_translation(empty, false)).toEqual({})
    expect(validate_about_translation(empty, true)).toEqual({ text_html: MESSAGES.text_required })

    const marked = make_form({
      text_html: '<p>[WORKING <strong>DRAFT</strong>] Text</p>',
      stats_labels: labels('ok', '[working draft] x'),
      photo_alt: '[WORKING DRAFT]',
    })
    expect(validate_about_translation(marked, false)).toEqual({})
    expect(validate_about_translation(marked, true)).toEqual({
      text_html: TRANSLATION_MESSAGES.marker,
      'stats_labels[1].label': TRANSLATION_MESSAGES.marker,
      photo_alt: TRANSLATION_MESSAGES.marker,
    })
  })

  it('checks lengths and repeated labels like the API', () => {
    const form = make_form({
      text_html: `<p>${'a'.repeat(6001)}</p>`,
      stats_labels: labels('People', '', '', ' people ', 'x'.repeat(121)),
      photo_alt: 'x'.repeat(301),
    })
    expect(validate_about_translation(form, false)).toEqual({
      text_html: ABOUT_MESSAGES.too_long(6000),
      'stats_labels[3].label': MESSAGES.label_duplicate,
      'stats_labels[4].label': ABOUT_MESSAGES.too_long(120),
      photo_alt: ABOUT_MESSAGES.too_long(300),
    })
    expect(
      validate_about_translation(
        make_form({ text_html: `<p>${'<strong>a</strong>'.repeat(1200)}</p>` }),
        false
      )
    ).toEqual({ text_html: ABOUT_MESSAGES.text_html_too_long })
  })
})

describe('API messages', () => {
  it.each([
    [
      'text_html',
      'The formatting is broken and could not be repaired. Remove the formatting and try again.',
      UNSTABLE_HTML_MESSAGE,
    ],
    ['text_html', 'Text is required.', MESSAGES.text_required],
    ['text_html', 'Field is required.', TRANSLATION_MESSAGES.required],
    ['photo_alt', 'Remove the working text marker before publishing.', TRANSLATION_MESSAGES.marker],
    ['text_html', 'Must not exceed 20000 characters of HTML.', ABOUT_MESSAGES.text_html_too_long],
    ['photo_alt', 'Must not exceed 300 characters.', ABOUT_MESSAGES.too_long(300)],
    ['stats_labels', 'Must not contain more than 8 items.', ABOUT_MESSAGES.too_many_stats(8)],
    ['stats_labels[0].label', 'Duplicate item.', MESSAGES.label_duplicate],
    ['stats_labels[0].source_label', 'Unknown figure label.', MESSAGES.label_unknown],
    ['stats_labels[0].label', 'Something new.', 'Zkontrolujte anglické popisky čísel.'],
    ['something', 'Something new.', 'Zkontrolujte údaje překladu.'],
  ])('translates %s: %s', (field, message, translated) => {
    expect(translate_about_translation_message(field, message)).toBe(translated)
  })

  it('shows a problem of the Czech label at its translation', () => {
    const error = new ApiValidationError('x', [
      { field: 'stats_labels[1].source_label', message: 'Unknown figure label.' },
      { field: 'stats_labels[1].label', message: 'Duplicate item.' },
    ])
    expect(get_translation_field_errors(error)).toEqual({
      'stats_labels[1].label': MESSAGES.label_unknown,
    })
  })
})
