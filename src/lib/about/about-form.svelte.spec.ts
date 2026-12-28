import { describe, expect, it } from 'vitest'
import { UNSTABLE_HTML_MESSAGE } from '$lib/richtext-messages'
import { ApiValidationError } from '$lib/errors'
import { WORKING_TEXT_MESSAGE } from '$lib/translation/translation'
import type { AdminAboutPage } from '../../types/about-page'
import {
  MESSAGES,
  get_server_field_errors,
  is_about_form_dirty,
  normalize_stat_value,
  to_about_form_data,
  to_about_patch,
  translate_api_message,
  validate_about_form,
  type AboutFormData,
} from './about-form'

// Runs in the browser project: the visible text length is read through the DOM.

const LAST_YEAR = 2027

function make_page(overrides: Partial<AdminAboutPage> = {}): AdminAboutPage {
  return {
    text_html: '<p>Persefona vznikla v roce 2007.</p>',
    stats_year: 2020,
    stats: [
      { value: '458', label: 'klientů' },
      { value: '2\u00a0859', label: 'konzultací' },
    ],
    photo_url: null,
    photo_url_large: null,
    photo_alt: '',
    created_at: '2026-01-02T03:04:05Z',
    updated_at: '2026-01-02T03:04:05Z',
    translations: {
      en: {
        status: 'missing',
        is_outdated: false,
        text_html: '',
        stats_labels: [],
        photo_alt: '',
        published_at: null,
        created_at: null,
        updated_at: null,
      },
    },
    ...overrides,
  }
}

function make_form(overrides: Partial<AboutFormData> = {}): AboutFormData {
  return { ...to_about_form_data(make_page()), ...overrides }
}

describe('normalize_stat_value', () => {
  it.each([
    ['2 859', '2\u00a0859'],
    ['  1 000 000 ', '1\u00a0000\u00a0000'],
    ['2\u00a0859', '2\u00a0859'],
    ['50 %', '50 %'],
    ['+ 5', '+ 5'],
  ])('turns %j into %j like the API', (value, normalized) => {
    expect(normalize_stat_value(value)).toBe(normalized)
  })
})

describe('to_about_patch', () => {
  it('sends nothing for an untouched form, also with the plain space the API stores as NBSP', () => {
    const saved = make_form()
    const form = make_form()
    form.stats[1].value = '2 859'

    expect(to_about_patch(form, saved)).toEqual({})
    expect(is_about_form_dirty(form, saved)).toBe(false)
  })

  it('sends only the changed fields, the figures whole', () => {
    const saved = make_form()
    const form = make_form({ photo_alt: '  Poradna  ' })
    form.stats[0].label = ' klientek '

    expect(to_about_patch(form, saved)).toEqual({
      stats: [
        { value: '458', label: 'klientek' },
        { value: '2\u00a0859', label: 'konzultací' },
      ],
      photo_alt: 'Poradna',
    })
  })

  it('clears an emptied year with an explicit null', () => {
    const saved = make_form()

    expect(to_about_patch(make_form({ stats_year: null, stats: [] }), saved)).toEqual({
      stats_year: null,
      stats: [],
    })
    expect(to_about_patch(make_form({ stats_year: undefined }), saved)).toEqual({
      stats_year: null,
    })
  })

  it('sends the text trimmed when it changed', () => {
    expect(to_about_patch(make_form({ text_html: ' <p>Nový</p> ' }), make_form())).toEqual({
      text_html: '<p>Nový</p>',
    })
  })

  it('compares the stored text in the editor serialization', () => {
    const page = make_page({ text_html: '<p>a<b>b</b></p>' })
    const normalize = (html: string) => html.replace(/<(\/?)b>/g, '<$1strong>')
    const saved = to_about_form_data(page, normalize)

    expect(saved.text_html).toBe('<p>a<strong>b</strong></p>')
    expect(to_about_patch(to_about_form_data(page, normalize), saved)).toEqual({})
  })
})

describe('validate_about_form', () => {
  it('accepts the stored page', () => {
    expect(validate_about_form(make_form(), false, LAST_YEAR)).toEqual({})
  })

  it('asks for a text with visible words', () => {
    expect(validate_about_form(make_form({ text_html: '<p> </p>' }), false, LAST_YEAR)).toEqual({
      text_html: MESSAGES.text_required,
    })
  })

  it('counts the visible text and the HTML separately', () => {
    const long_text = `<p>${'á'.repeat(6001)}</p>`
    expect(validate_about_form(make_form({ text_html: long_text }), false, LAST_YEAR)).toEqual({
      text_html: MESSAGES.too_long(6000),
    })

    const heavy_html = `<p>${'<strong>a</strong>'.repeat(1200)}</p>`
    expect(validate_about_form(make_form({ text_html: heavy_html }), false, LAST_YEAR)).toEqual({
      text_html: MESSAGES.text_html_too_long,
    })
  })

  it('needs a year for figures and keeps it in range', () => {
    expect(validate_about_form(make_form({ stats_year: null }), false, LAST_YEAR)).toEqual({
      stats_year: MESSAGES.year_required,
    })
    expect(
      validate_about_form(make_form({ stats_year: null, stats: [] }), false, LAST_YEAR)
    ).toEqual({})
    for (const year of [1989, 2028, 2020.5]) {
      expect(validate_about_form(make_form({ stats_year: year }), false, LAST_YEAR)).toEqual({
        stats_year: MESSAGES.year_range(1990, LAST_YEAR),
      })
    }
  })

  it('refuses the working text marker, as the page has no draft', () => {
    const form = make_form({
      text_html: '<p>[PRACOVNÍ <strong>TEXT</strong>] Text</p>',
      stats: [{ key: 1, value: '1', label: '[pracovní text] klientů' }],
      photo_alt: '[PRACOVNÍ TEXT]',
    })

    expect(validate_about_form(form, false, LAST_YEAR)).toEqual({
      text_html: WORKING_TEXT_MESSAGE,
      'stats[0].label': WORKING_TEXT_MESSAGE,
      photo_alt: WORKING_TEXT_MESSAGE,
    })
  })

  it('checks every figure like the API', () => {
    const form = make_form({
      stats: [
        { key: 1, value: '', label: '' },
        { key: 2, value: '12 a', label: 'x'.repeat(121) },
        { key: 3, value: '%', label: 'Klientů' },
        { key: 4, value: '1 234 567 890', label: ' klientů ' },
        { key: 5, value: '1', label: 'KLIENTŮ' },
      ],
    })

    expect(validate_about_form(form, false, LAST_YEAR)).toEqual({
      'stats[0].value': MESSAGES.value_required,
      'stats[0].label': MESSAGES.label_required,
      'stats[1].value': MESSAGES.value_characters,
      'stats[1].label': MESSAGES.too_long(120),
      'stats[2].value': MESSAGES.value_digit,
      'stats[3].value': MESSAGES.too_long(12),
      'stats[3].label': MESSAGES.label_duplicate,
      'stats[4].label': MESSAGES.label_duplicate,
    })
  })

  it('allows at most eight figures', () => {
    const stats = Array.from({ length: 9 }, (_, index) => ({
      key: index,
      value: String(index + 1),
      label: `Údaj ${index + 1}`,
    }))

    expect(validate_about_form(make_form({ stats }), false, LAST_YEAR)).toEqual({
      stats: MESSAGES.too_many_stats(8),
    })
  })

  it('needs an alt only while there is a photo', () => {
    expect(validate_about_form(make_form({ photo_alt: ' ' }), false, LAST_YEAR)).toEqual({})
    expect(validate_about_form(make_form({ photo_alt: ' ' }), true, LAST_YEAR)).toEqual({
      photo_alt: MESSAGES.alt_required,
    })
    expect(
      validate_about_form(make_form({ photo_alt: 'á'.repeat(301) }), false, LAST_YEAR)
    ).toEqual({ photo_alt: MESSAGES.too_long(300) })
  })
})

describe('translate_api_message', () => {
  it.each([
    [
      'text_html',
      'The formatting is broken and could not be repaired. Remove the formatting and try again.',
      UNSTABLE_HTML_MESSAGE,
    ],
    ['text_html', 'Text is required.', MESSAGES.text_required],
    ['text_html', 'Must not exceed 20000 characters of HTML.', MESSAGES.text_html_too_long],
    ['text_html', 'Must not exceed 6000 characters.', MESSAGES.too_long(6000)],
    ['stats_year', 'Year must be between 1990 and 2027.', MESSAGES.year_range(1990, 2027)],
    ['stats_year', 'Year is required when there are figures.', MESSAGES.year_required],
    ['stats', 'Must not contain more than 8 items.', MESSAGES.too_many_stats(8)],
    ['stats[0].value', 'Value is required.', MESSAGES.value_required],
    ['stats[0].value', 'Must not exceed 12 characters.', MESSAGES.too_long(12)],
    [
      'stats[0].value',
      'Use only digits, spaces and the characters , . % + –.',
      MESSAGES.value_characters,
    ],
    ['stats[0].value', 'Value must contain a digit.', MESSAGES.value_digit],
    ['stats[1].label', 'Label is required.', MESSAGES.label_required],
    ['stats[1].label', 'Must not exceed 120 characters.', MESSAGES.too_long(120)],
    ['stats[1].label', 'Duplicate item.', MESSAGES.label_duplicate],
    ['photo_alt', 'Alt text is required for the photo.', MESSAGES.alt_required],
    ['photo_alt', 'Must not exceed 300 characters.', MESSAGES.too_long(300)],
    ['text_html', 'Must not be null.', MESSAGES.not_null],
    ['photo_alt', 'Remove the working text marker before publishing.', WORKING_TEXT_MESSAGE],
  ])('translates %s: %s', (field, message, translated) => {
    expect(translate_api_message(field, message)).toBe(translated)
  })

  it.each([
    ['text_html', 'Zkontrolujte text o organizaci.'],
    ['stats_year', 'Zkontrolujte rok.'],
    ['stats[3].label', 'Zkontrolujte čísla.'],
    ['photo_alt', 'Zkontrolujte popis fotky.'],
    ['something', 'Zkontrolujte údaje stránky.'],
  ])('never shows an unknown English message for %s', (field, fallback) => {
    expect(translate_api_message(field, 'Something new happened.')).toBe(fallback)
  })

  it('keeps the first message of each field', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'text_html', message: 'Text is required.' },
      { field: 'text_html', message: 'Must not be null.' },
      { field: 'stats[2].label', message: 'Duplicate item.' },
    ])

    expect(get_server_field_errors(error)).toEqual({
      text_html: MESSAGES.text_required,
      'stats[2].label': MESSAGES.label_duplicate,
    })
  })
})
