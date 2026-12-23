import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  format_file_size,
  get_api_messages,
  get_current_year,
  get_server_field_errors,
  get_upload_error_message,
  validate_year,
} from './annual-report-form'

// Every message persefona-api sends for an annual report field (`annualreports/model.go` and
// `annualreports/file_handlers.go`). A new or reworded message there needs its translation here.
const API_FIELD_MESSAGES = [
  'Year is required.',
  'Year must be between 1990 and the current year.',
  'An annual report for this year already exists.',
  'Upload the PDF before publishing.',
  'A PDF file is required in the "file" field.',
  'The PDF must not exceed 30 MB.',
  'The file is not a valid PDF.',
  'Encrypted or password-protected PDFs are not accepted.',
  'The upload was interrupted. Try again.',
]

describe('validate_year', () => {
  it('accepts 1990 up to the current year', () => {
    expect(validate_year(1990, 2026)).toBe('')
    expect(validate_year(2026, 2026)).toBe('')
  })

  it('asks for a missing year', () => {
    expect(validate_year(null, 2026)).toBe('Vyplňte rok.')
  })

  it('refuses a year out of range or with a fraction', () => {
    for (const year of [1989, 2027, 2024.5]) {
      expect(validate_year(year, 2026)).toBe('Rok musí být celé číslo od 1990 do 2026.')
    }
  })

  it('takes the current year from the clock', () => {
    expect(get_current_year(new Date('2027-01-01T00:00:00'))).toBe(2027)
  })
})

describe('format_file_size', () => {
  it('uses decimal units like the website card', () => {
    expect(format_file_size(768)).toBe('0,8 kB')
    expect(format_file_size(2_457_600)).toBe('2,5 MB')
    expect(format_file_size(31_457_280)).toBe('31,5 MB')
  })
})

describe('API messages', () => {
  it('translates every field message of the API to Czech', () => {
    const messages = get_api_messages(2026)
    for (const message of API_FIELD_MESSAGES) {
      expect(messages[message], message).toBeTruthy()
      expect(messages[message]).not.toBe(message)
    }
    expect(Object.keys(messages)).toHaveLength(API_FIELD_MESSAGES.length)
  })

  it('names the current year in the range message', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'year', message: 'Year must be between 1990 and the current year.' },
    ])
    expect(get_server_field_errors(error, 2026).year).toContain('od 1990 do 2026')
  })

  it('gives an unknown message a general Czech text for its field', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'file', message: 'Something new.' },
    ])
    expect(get_server_field_errors(error, 2026).file).toBe(
      'Server soubor odmítl. Zkontrolujte, že jde o PDF bez hesla, a zkuste to znovu.'
    )
  })
})

describe('get_upload_error_message', () => {
  it('explains a refused file in Czech', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'file', message: 'Encrypted or password-protected PDFs are not accepted.' },
    ])
    expect(get_upload_error_message(error, 2026)).toBe(
      'PDF je chráněné heslem nebo šifrované. Uložte ho bez hesla a ochrany a nahrajte znovu.'
    )
  })

  it('asks to wait when the uploads are busy or the storage is down', () => {
    expect(get_upload_error_message(new ApiError('Too many uploads.', 503), 2026)).toBe(
      'Nahrávání je teď přetížené nebo nedostupné. Zkuste to prosím za chvíli.'
    )
  })

  it('names a network failure', () => {
    expect(get_upload_error_message(new TypeError('Failed to fetch'), 2026)).toBe(
      'Zkontrolujte připojení k internetu a zkuste to znovu.'
    )
  })
})
