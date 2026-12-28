import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  SERVICE_API_MESSAGES,
  get_service_error_message,
  get_service_field_errors,
  get_service_order_error,
  translate_service_message,
} from './service-messages'

// Every message persefona-api sends for a field of a service or its translation
// (`internal/services/validation.go`, `richtext.MsgUnstableHTML`). A new or reworded message there
// needs its translation here.
const FIELD_MESSAGES = [
  'The formatting is broken and could not be repaired. Remove the formatting and try again.',
  'Group must be violence or anger.',
  'Title is required.',
  'Title is required for publishing.',
  'Description is required for publishing.',
  'Another service of this group has the same title.',
  'Write the note in normal case; the website capitalises it.',
  'Item must not be blank.',
  'Duplicate item.',
  'Field is required.',
  'Must list every service of the group exactly once.',
]

const MARKER_MESSAGE = 'Remove the working text marker before publishing.'
const GENERAL_TEXT = 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.'

describe('translate_service_message', () => {
  it('knows every field message of the API', () => {
    for (const message of FIELD_MESSAGES) {
      expect(translate_service_message(message, 'cs'), message).toBeTruthy()
      expect(translate_service_message(message, 'cs')).not.toBe(message)
    }
    expect(Object.keys(SERVICE_API_MESSAGES).sort()).toEqual([...FIELD_MESSAGES].sort())
  })

  it('names the marker of the language', () => {
    expect(translate_service_message(MARKER_MESSAGE, 'cs')).toContain('[PRACOVNÍ TEXT]')
    expect(translate_service_message(MARKER_MESSAGE, 'en')).toContain('[WORKING DRAFT]')
  })

  it.each([
    ['Must not exceed 80 characters.', 'Může mít nejvýše 80 znaků.'],
    ['Must not exceed 10000 characters of HTML.', 'Podrobnosti jsou příliš dlouhé. Zkraťte je.'],
    ['Must not contain more than 5 items.', 'Seznam může mít nejvýše 5 položek.'],
  ])('translates %j', (message, czech) => {
    expect(translate_service_message(message, 'cs')).toBe(czech)
  })

  it('never shows an unknown English message', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'tags[1]', message: 'Something new.' },
      { field: 'color', message: 'Something new.' },
    ])
    expect(get_service_field_errors(error, 'cs')).toEqual({
      'tags[1]': 'Zkontrolujte štítek.',
      color: 'Údaj se nepodařilo uložit. Obnovte stránku a zkuste to znovu.',
    })
    expect(get_service_order_error(error)).not.toContain('Something')
  })
})

describe('get_service_error_message', () => {
  it.each([
    [404, 'Service not found.'],
    [400, 'Invalid service ID.'],
    [409, 'Service is already published.'],
    [409, 'Service is not published.'],
    [409, 'Service list changed; reload and try again.'],
    [404, 'Translation not found.'],
    [409, 'Translation is already published.'],
    [409, 'Translation is not published.'],
    [400, 'Unsupported language.'],
  ])('%i %s has its own Czech text', (status, message) => {
    const text = get_service_error_message(new ApiError(message, status))
    expect(text).not.toBe(message)
    expect(text).not.toBe(GENERAL_TEXT)
  })

  it('gives anything else a general text', () => {
    expect(get_service_error_message(new ApiError('Internal server error.', 500))).toBe(
      GENERAL_TEXT
    )
    expect(get_service_error_message(new TypeError('Failed to fetch'))).toContain('připojení')
  })
})
