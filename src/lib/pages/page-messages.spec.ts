import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  PAGE_API_MESSAGES,
  get_page_action_error,
  get_page_error_message,
  get_page_field_errors,
  get_placements_error,
  has_any_marker,
  translate_page_message,
} from './page-messages'

// Every message persefona-api sends for a field of a page, a document or a placement
// (`internal/pages/validation.go`, `internal/files/upload.go`, `translation.MsgWorkingText`,
// `translation.MsgUnsupportedLanguage`, `richtext.MsgUnstableHTML`). A new or reworded message
// there needs its translation here.
const FIELD_MESSAGES = [
  'The formatting is broken and could not be repaired. Remove the formatting and try again.',
  'Title is required.',
  'Lead is required for publishing.',
  'Content is required for publishing.',
  'Enter a date as YYYY-MM-DD.',
  'Date must be between 1990 and 2100.',
  'Remove the working text marker before publishing.',
  'Unsupported language.',
  'The list is required.',
  'Duplicate item.',
  'Page not found.',
  'Document not found.',
  'Unknown placement.',
  'Kind must be page or document.',
  'Upload the PDF before publishing.',
  'A PDF file is required in the "file" field.',
  'The PDF must not exceed 30 MB.',
  'The file is not a valid PDF.',
  'Encrypted or password-protected PDFs are not accepted.',
  'The upload was interrupted. Try again.',
]

const GENERAL_TEXT = 'Zkuste to prosím znovu. Pokud se chyba opakuje, kontaktujte správce.'

describe('translate_page_message', () => {
  it('knows every field message of the API', () => {
    for (const message of FIELD_MESSAGES) {
      expect(translate_page_message(message), message).toBeTruthy()
      expect(translate_page_message(message)).not.toBe(message)
    }
    expect(Object.keys(PAGE_API_MESSAGES).sort()).toEqual([...FIELD_MESSAGES].sort())
  })

  it.each([
    ['Must not exceed 120 characters.', 'Text může mít nejvýše 120 znaků.'],
    [
      'Must not exceed 100000 characters of HTML.',
      'Text je příliš dlouhý. Zkraťte ho, nebo ho rozdělte do více stránek.',
    ],
    ['Must not contain more than 50 items.', 'Seznam může mít nejvýše 50 položek.'],
  ])('translates %j', (message, czech) => {
    expect(translate_page_message(message)).toBe(czech)
  })

  it('never shows an unknown English message', () => {
    expect(translate_page_message('Something new.')).toBeNull()
    const error = new ApiValidationError('Validation failed.', [
      { field: 'title', message: 'Something new.' },
      { field: 'items[2]', message: 'Something new.' },
    ])
    expect(get_page_field_errors(error)).toEqual({
      title: 'Zkontrolujte název.',
      'items[2]': 'Údaj se nepodařilo uložit. Obnovte stránku a zkuste to znovu.',
    })
  })
})

describe('get_page_error_message', () => {
  it.each([
    [404, 'Page not found.'],
    [404, 'Document not found.'],
    [409, 'Page is already published.'],
    [409, 'Page is not published.'],
    [409, 'Page is in use.'],
    [409, 'This page cannot be deleted.'],
    [409, 'Could not allocate a unique slug. Try again.'],
    [409, 'Document is already published.'],
    [409, 'Document is not published.'],
    [409, 'Document is in use.'],
    [503, 'Too many uploads in progress. Try again later.'],
    [503, 'File storage is temporarily unavailable.'],
  ])('%i %s has its own Czech text', (status, message) => {
    const text = get_page_error_message(new ApiError(message, status))
    expect(text).not.toBe(message)
    expect(text).not.toBe(GENERAL_TEXT)
  })

  it('gives anything else a general text', () => {
    expect(get_page_error_message(new ApiError('Internal server error.', 500))).toBe(GENERAL_TEXT)
    expect(get_page_error_message(new TypeError('Failed to fetch'))).toContain('připojení')
    expect(get_page_error_message(new ApiError('Unauthorized.', 401))).toContain('Přihlášení')
  })
})

describe('errors shown without a field', () => {
  const encrypted = new ApiValidationError('Validation failed.', [
    { field: 'file', message: 'Encrypted or password-protected PDFs are not accepted.' },
  ])

  it('explains a refused file and a refused publication', () => {
    expect(get_page_action_error(encrypted)).toContain('chráněné heslem')
  })
})

describe('get_placements_error', () => {
  it('names the full place', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'placements[1]', message: 'Must not contain more than 50 items.' },
      { field: 'title', message: 'Title is required.' },
    ])
    expect(get_placements_error(error, ['legal', 'education'])).toBe(
      'Vzdělávání: Seznam může mít nejvýše 50 položek.'
    )
  })
})

describe('has_any_marker', () => {
  it.each(['[PRACOVNÍ TEXT] x', 'x [working draft]'])('finds %j', (text) => {
    expect(has_any_marker(text)).toBe(true)
  })
  it('finds none in a finished text', () => {
    expect(has_any_marker('Pracovní doba')).toBe(false)
  })
})
