import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import { get_photo_error_message, get_photo_warnings } from './about-photo'

describe('get_photo_warnings', () => {
  it.each([
    [1320, 880],
    [4000, 2667],
    [2640, 880],
    [1600, 1600],
  ])('has nothing to say about %i × %i px', (width, height) => {
    expect(get_photo_warnings({ width, height })).toEqual([])
  })

  it('warns about a photo smaller than 1320 × 880 px', () => {
    const warnings = get_photo_warnings({ width: 1200, height: 800 })

    expect(warnings.map(({ title }) => title)).toEqual(['Fotka je menší, než doporučujeme'])
    expect(warnings[0].text).toContain('1200 × 800 px')
  })

  it('warns about a photo wider than 3 : 1', () => {
    const warnings = get_photo_warnings({ width: 4000, height: 1000 })

    expect(warnings.map(({ title }) => title)).toEqual(['Fotka je hodně široká'])
    expect(warnings[0].text).toContain('4 : 1')
  })

  it('warns about a portrait photo, and about its size too', () => {
    expect(get_photo_warnings({ width: 800, height: 1200 }).map(({ title }) => title)).toEqual([
      'Fotka je menší, než doporučujeme',
      'Fotka je na výšku',
    ])
  })
})

describe('get_photo_error_message', () => {
  it('names the known reasons of the API in Czech', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'file', message: 'File must not exceed 10 MiB.' },
    ])

    expect(get_photo_error_message('upload', error)).toBe(
      'Server fotku odmítl. Použijte fotku ve formátu JPEG, PNG nebo WebP. Fotka může mít nejvýše 10 MiB.'
    )
  })

  it('asks for the alt when the API refused the photo without one', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'photo_alt', message: 'Alt text is required for the photo.' },
    ])

    expect(get_photo_error_message('upload', error)).toContain('popis fotky')
  })

  it('never shows an unknown English reason', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'file', message: 'Something new.' },
    ])

    expect(get_photo_error_message('upload', error)).not.toContain('Something')
  })

  it.each([
    [new ApiError('Image storage is temporarily unavailable.', 503), 'Úložiště fotek'],
    [new ApiError('Unauthorized.', 401), 'Přihlášení vypršelo'],
    [new TypeError('Failed to fetch'), 'připojení k internetu'],
    [new ApiError('Internal server error.', 500), 'Zkuste to prosím znovu'],
  ])('explains %s', (error, text) => {
    expect(get_photo_error_message('remove', error)).toContain(text)
  })
})
