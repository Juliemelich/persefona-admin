import { describe, expect, it } from 'vitest'
import { UNSTABLE_HTML_MESSAGE } from '$lib/richtext-messages'
import { ApiValidationError } from '$lib/errors'
import { WORKING_TEXT_MESSAGE } from '$lib/translation/translation'
import type { AdminContactsPage, OfficeHours } from '../../types/contacts-page'
import {
  MESSAGES,
  create_office_hours,
  get_server_field_errors,
  is_contacts_form_dirty,
  to_contacts_form_data,
  to_contacts_patch,
  translate_contacts_message,
  validate_contacts_form,
  type ContactsFormData,
} from './contacts-form'

// Runs in the browser project: the visible text length is read through the DOM.

const hours = (day: number, opens_at = '09:00', closes_at = '17:00'): OfficeHours => ({
  day,
  opens_at,
  closes_at,
})
const rows = (...items: OfficeHours[]) => items.map((item, key) => ({ key, ...item }))

const PAGE: AdminContactsPage = {
  office_hours: [hours(1), hours(3)],
  office_note: 'Poznámka',
  directions_html: '<p>Cesta</p>',
  outreach_html: '',
  created_at: '2026-01-02T03:04:05Z',
  updated_at: '2026-01-02T03:04:05Z',
  translations: {
    en: {
      status: 'missing',
      is_outdated: false,
      office_note: '',
      directions_html: '',
      outreach_html: '',
      published_at: null,
      created_at: null,
      updated_at: null,
    },
  },
}

const make_form = (overrides: Partial<ContactsFormData> = {}): ContactsFormData => ({
  ...to_contacts_form_data(PAGE),
  ...overrides,
})

describe('to_contacts_patch', () => {
  it('sends nothing for an untouched form, an empty editor and rows in another order', () => {
    const form = make_form({
      office_hours: rows(hours(3), hours(1)),
      office_note: ' Poznámka ',
      outreach_html: '<p></p>',
    })

    expect(to_contacts_patch(form, make_form())).toEqual({})
    expect(is_contacts_form_dirty(form, make_form())).toBe(false)
  })

  it('sends the whole hours without keys, in the order of the form', () => {
    const form = make_form({ office_hours: rows(hours(5), hours(1)) })

    expect(to_contacts_patch(form, make_form())).toEqual({ office_hours: [hours(5), hours(1)] })
  })

  it('sends an emptied part as empty', () => {
    const form = make_form({ office_hours: [], office_note: '', directions_html: '<p> </p>' })

    expect(to_contacts_patch(form, make_form())).toEqual({
      office_hours: [],
      office_note: '',
      directions_html: '',
    })
  })
})

describe('create_office_hours', () => {
  it('starts on Monday and continues the week with the same times', () => {
    expect(create_office_hours([])).toMatchObject(hours(1, '', ''))
    expect(create_office_hours(rows(hours(1, '08:00', '12:00')))).toMatchObject(
      hours(2, '08:00', '12:00')
    )
    expect(create_office_hours(rows(hours(7)))).toMatchObject(hours(7, '', ''))
  })
})

describe('validate_contacts_form', () => {
  it('accepts empty parts and a lunch break, also when the intervals touch', () => {
    const form = make_form({
      office_hours: rows(hours(1, '13:00', '17:00'), hours(1, '09:00', '13:00'), hours(2)),
      office_note: '',
      directions_html: '',
    })

    expect(validate_contacts_form(form)).toEqual({})
  })

  it('checks every row like the API', () => {
    const form = make_form({
      office_hours: rows(
        hours(1, '09:00', '12:00'),
        hours(1, '11:00', '13:00'),
        hours(2, '', '12:00'),
        hours(3, '12:00', '12:00'),
        hours(9, '09:00', ''),
        hours(4, '24:00', '25:00')
      ),
    })

    expect(validate_contacts_form(form)).toEqual({
      'office_hours[1].opens_at': MESSAGES.overlap,
      'office_hours[2].opens_at': MESSAGES.time,
      'office_hours[3].closes_at': MESSAGES.closes_after,
      'office_hours[4].day': MESSAGES.day,
      'office_hours[4].closes_at': MESSAGES.time,
      'office_hours[5].opens_at': MESSAGES.time,
      'office_hours[5].closes_at': MESSAGES.time,
    })
  })

  it('checks the number of rows and the lengths', () => {
    const form = make_form({
      office_hours: rows(
        ...Array.from({ length: 15 }, (_, i) => hours((i % 7) + 1, `0${i % 10}:00`))
      ),
      office_note: 'x'.repeat(301),
      directions_html: `<p>${'a'.repeat(5001)}</p>`,
      outreach_html: `<p>${'<strong>a</strong>'.repeat(1200)}</p>`,
    })

    expect(validate_contacts_form(form)).toMatchObject({
      office_hours: MESSAGES.too_many_hours(14),
      office_note: MESSAGES.too_long(300),
      directions_html: MESSAGES.too_long(5000),
      outreach_html: MESSAGES.html_too_long,
    })
    expect(
      validate_contacts_form(
        make_form({ office_note: 'x'.repeat(300), directions_html: `<p>${'a'.repeat(5000)}</p>` })
      )
    ).toEqual({})
  })

  it('refuses the working text marker, as the page has no draft', () => {
    const form = make_form({
      office_note: '[pracovní text] zavřeno',
      directions_html: '<p>[PRACOVNÍ <em>TEXT</em>]</p>',
      outreach_html: '<ul><li>[PRACOVNÍ TEXT]</li></ul>',
    })

    expect(validate_contacts_form(form)).toEqual({
      office_note: WORKING_TEXT_MESSAGE,
      directions_html: WORKING_TEXT_MESSAGE,
      outreach_html: WORKING_TEXT_MESSAGE,
    })
  })
})

describe('translate_contacts_message', () => {
  // Every message of `contactspage/validation.go`; a new one belongs here too.
  it.each([
    [
      'directions_html',
      'The formatting is broken and could not be repaired. Remove the formatting and try again.',
      UNSTABLE_HTML_MESSAGE,
    ],
    ['office_note', 'Must not be null.', MESSAGES.not_null],
    ['office_hours[0].day', 'Day must be between 1 and 7.', MESSAGES.day],
    ['office_hours[0].opens_at', 'Time must be in the HH:MM format.', MESSAGES.time],
    [
      'office_hours[0].closes_at',
      'Closing time must be after opening time.',
      MESSAGES.closes_after,
    ],
    ['office_hours[1].opens_at', 'Overlaps another interval of the same day.', MESSAGES.overlap],
    ['office_hours', 'Must not contain more than 14 items.', MESSAGES.too_many_hours(14)],
    ['office_note', 'Must not exceed 300 characters.', MESSAGES.too_long(300)],
    ['directions_html', 'Must not exceed 5000 characters.', MESSAGES.too_long(5000)],
    ['outreach_html', 'Must not exceed 20000 characters of HTML.', MESSAGES.html_too_long],
    ['office_note', 'Remove the working text marker before publishing.', WORKING_TEXT_MESSAGE],
  ])('translates %s: %s', (field, message, translated) => {
    expect(translate_contacts_message(field, message)).toBe(translated)
  })

  it.each([
    ['office_hours[3].day', 'Zkontrolujte úřední hodiny.'],
    ['office_note', 'Zkontrolujte poznámku.'],
    ['directions_html', 'Zkontrolujte popis cesty.'],
    ['outreach_html', 'Zkontrolujte text o terénních službách.'],
    ['something', 'Zkontrolujte údaje stránky.'],
  ])('never shows an unknown English message for %s', (field, fallback) => {
    expect(translate_contacts_message(field, 'Something new happened.')).toBe(fallback)
  })

  it('keeps the first message of each field', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'office_note', message: 'Must not exceed 300 characters.' },
      { field: 'office_note', message: 'Must not be null.' },
    ])

    expect(get_server_field_errors(error)).toEqual({ office_note: MESSAGES.too_long(300) })
  })
})
