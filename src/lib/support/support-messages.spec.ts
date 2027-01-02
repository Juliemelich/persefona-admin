import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  format_period,
  get_max_support_year,
  get_support_common_error,
  get_support_field_errors,
  translate_support_message,
} from './support-messages'

// Every message persefona-api `internal/support` sends for a field (`validation.go`,
// `funder_handlers.go`). A new or reworded message there needs its translation in
// `support-messages.ts` and its line here.
const API_FIELD_MESSAGES = [
  'Remove the working text marker before publishing.',
  'Must not be null.',
  'Must not exceed 200 characters.',
  'Must not exceed 1000 characters.',
  'Name is required.',
  'A funder with this name already exists.',
  'Title is required.',
  'Perex is required.',
  'Start date is required.',
  'Enter a date as YYYY-MM-DD.',
  'Date must be between 1990 and 2100.',
  'End date must not be before the start date.',
  'Funder not found.',
  'Year is required.',
  'Year must be between 2005 and next year.',
  'This year already exists.',
  'Project list is required.',
  'Must not contain more than 50 items.',
  'Project not found.',
  'Duplicate item.',
  'Add at least one project before publishing.',
  'File must be a PNG, WebP or JPEG image. Convert SVG to PNG.',
  'A PNG, WebP or JPEG image is required in the "file" field.',
  'File must not exceed 5 MiB.',
  'Image must be at most 8000×8000 pixels.',
]

describe('support API messages', () => {
  it('translates every field message of the API to Czech', () => {
    for (const message of API_FIELD_MESSAGES) {
      const translated = translate_support_message(message, 2027)
      expect(translated, message).toBeTruthy()
      expect(translated).not.toBe(message)
    }
  })

  it('fills in the numbers and the year range', () => {
    expect(translate_support_message('Must not exceed 600 characters.')).toBe(
      'Text může mít nejvýše 600 znaků.'
    )
    expect(translate_support_message('Must not contain more than 50 items.')).toBe(
      'Rok může mít nejvýše 50 projektů.'
    )
    expect(translate_support_message('Year must be between 2005 and next year.', 2027)).toBe(
      'Rok musí být od 2005 do 2027.'
    )
  })

  it('never shows an unknown English message', () => {
    expect(translate_support_message('Something new.')).toBeNull()
    const errors = get_support_field_errors(
      new ApiValidationError('Validation failed.', [
        { field: 'title', message: 'Something new.' },
        { field: 'project_ids[2]', message: 'Something else.' },
      ]),
      { title: 'Název se nepodařilo uložit.', project_ids: 'Projekty se nepodařilo uložit.' }
    )
    expect(errors).toEqual({
      title: 'Název se nepodařilo uložit.',
      'project_ids[2]': 'Projekty se nepodařilo uložit.',
    })
  })

  it('keeps the first message of a field', () => {
    const errors = get_support_field_errors(
      new ApiValidationError('Validation failed.', [
        { field: 'name', message: 'Name is required.' },
        { field: 'name', message: 'Must not exceed 200 characters.' },
      ])
    )
    expect(errors.name).toBe('Vyplňte jméno poskytovatele.')
  })

  it('maps the common errors', () => {
    expect(get_support_common_error(new ApiError('Not found.', 404), 'Pryč.')).toBe('Pryč.')
    expect(get_support_common_error(new ApiError('Unauthorized.', 401), 'x')).toContain(
      'Přihlášení vypršelo'
    )
    expect(get_support_common_error(new TypeError('fetch failed'), 'x')).toContain('připojení')
  })

  it('allows next year', () => {
    expect(get_max_support_year(new Date('2026-12-25T12:00:00'))).toBe(2027)
  })
})

describe('format_period', () => {
  it('writes the period like the website card', () => {
    expect(format_period('2026-03-01', '2027-02-28')).toBe('1. 3. 2026 – 28. 2. 2027')
    expect(format_period('2026-03-01', null)).toBe('od 1. 3. 2026')
  })
})
