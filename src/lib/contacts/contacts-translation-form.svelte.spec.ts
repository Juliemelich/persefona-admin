import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import { UNSTABLE_HTML_MESSAGE } from '$lib/richtext-messages'
import { TRANSLATION_MESSAGES } from '$lib/translation/translation'
import { MESSAGES } from './contacts-form'
import {
  NO_TEXT_MESSAGE,
  follow_saved_translation,
  get_contacts_translation_error,
  get_translation_field_errors,
  has_translation_text,
  is_contacts_translation_dirty,
  to_contacts_translation_request,
  validate_contacts_translation,
} from './contacts-translation-form'

// Runs in the browser project: the visible text is read through the DOM.

const EMPTY = { office_note: '', directions_html: '', outreach_html: '' }

describe('contacts translation form', () => {
  it('sends empty editors as empty texts and does not count them as a change', () => {
    const form = { office_note: ' Closed ', directions_html: '<p></p>', outreach_html: '<p> </p>' }

    expect(to_contacts_translation_request(form)).toEqual({ ...EMPTY, office_note: 'Closed' })
    expect(is_contacts_translation_dirty({ ...form, office_note: '' }, EMPTY)).toBe(false)
    expect(is_contacts_translation_dirty(form, EMPTY)).toBe(true)
  })

  it('knows a translation without any text', () => {
    expect(has_translation_text({ ...EMPTY, directions_html: '<p></p>' })).toBe(false)
    expect(has_translation_text({ ...EMPTY, outreach_html: '<p>Text</p>' })).toBe(true)
  })

  it('takes over what the server changed and keeps unsaved edits', () => {
    const next = { office_note: 'New', directions_html: '<p>New</p>', outreach_html: '' }

    expect(follow_saved_translation({ ...EMPTY, office_note: 'Edited' }, EMPTY, next)).toEqual({
      ...next,
      office_note: 'Edited',
    })
  })

  it('lets a draft hold the marker, a public translation not', () => {
    const form = {
      office_note: '[working draft] x',
      directions_html: '<p>[WORKING <strong>DRAFT</strong>]</p>',
      outreach_html: '<p>Fine</p>',
    }

    expect(validate_contacts_translation(form, false)).toEqual({})
    expect(validate_contacts_translation(form, true)).toEqual({
      office_note: TRANSLATION_MESSAGES.marker,
      directions_html: TRANSLATION_MESSAGES.marker,
    })
  })

  it('checks the lengths of a draft too', () => {
    const form = {
      ...EMPTY,
      office_note: 'x'.repeat(301),
      outreach_html: `<p>${'a'.repeat(5001)}</p>`,
    }

    expect(validate_contacts_translation(form, false)).toEqual({
      office_note: MESSAGES.too_long(300),
      outreach_html: MESSAGES.too_long(5000),
    })
  })

  it('explains formatting the API could not repair', () => {
    const error = new ApiValidationError('Validation failed.', [
      {
        field: 'outreach_html',
        message:
          'The formatting is broken and could not be repaired. Remove the formatting and try again.',
      },
    ])

    expect(get_translation_field_errors(error).outreach_html).toBe(UNSTABLE_HTML_MESSAGE)
  })

  it('words the API messages in Czech', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'office_note', message: 'Remove the working text marker before publishing.' },
      { field: 'directions_html', message: 'Field is required.' },
      { field: 'outreach_html', message: 'Must not exceed 5000 characters.' },
    ])

    expect(get_translation_field_errors(error)).toEqual({
      office_note: TRANSLATION_MESSAGES.marker,
      directions_html: TRANSLATION_MESSAGES.required,
      outreach_html: MESSAGES.too_long(5000),
    })
    expect(get_contacts_translation_error(new ApiError('Translation has no text.', 400))).toBe(
      NO_TEXT_MESSAGE
    )
    expect(get_contacts_translation_error(new ApiError('Something new.', 500))).not.toContain(
      'Something'
    )
  })
})
