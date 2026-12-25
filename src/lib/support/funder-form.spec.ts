import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  get_funder_delete_error_message,
  get_logo_box_size,
  get_logo_error_message,
  get_logo_warnings,
  is_funder_form_dirty,
  to_funder_request,
  validate_funder_form,
} from './funder-form'
import type { AdminFunder } from '../../types/support'

const FUNDER: AdminFunder = {
  id: '3',
  name: 'Nadace',
  logo_url: null,
  logo_alt: null,
  project_count: 0,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}

const titles = (width: number, height: number) =>
  get_logo_warnings({ width, height }).map(({ title }) => title)

describe('funder form', () => {
  it('requires a name of at most 200 characters', () => {
    expect(validate_funder_form({ name: '  ', logo_alt: '' }).name).toBe(
      'Vyplňte jméno poskytovatele.'
    )
    expect(validate_funder_form({ name: 'ž'.repeat(201), logo_alt: '' }).name).toContain('200')
    expect(validate_funder_form({ name: 'ž'.repeat(200), logo_alt: 'a'.repeat(300) })).toEqual({})
    expect(validate_funder_form({ name: 'N', logo_alt: 'a'.repeat(301) }).logo_alt).toContain('300')
  })

  it('sends an empty alternative text as null', () => {
    expect(to_funder_request({ name: ' Nadace ', logo_alt: '  ' })).toEqual({
      name: 'Nadace',
      logo_alt: null,
    })
  })

  it('is dirty only when a trimmed value differs', () => {
    expect(is_funder_form_dirty({ name: 'Nadace ', logo_alt: '' }, FUNDER)).toBe(false)
    expect(is_funder_form_dirty({ name: 'Nadace', logo_alt: 'EU' }, FUNDER)).toBe(true)
  })
})

describe('logo warnings', () => {
  it('has none for a logo that fits the website box well', () => {
    expect(get_logo_warnings({ width: 760, height: 384 })).toEqual([])
    expect(get_logo_warnings({ width: 400, height: 200 })).toEqual([])
    // Exactly 6 : 1 and exactly 1 : 2 are still fine.
    expect(get_logo_warnings({ width: 1200, height: 200 })).toEqual([])
    expect(get_logo_warnings({ width: 400, height: 800 })).toEqual([])
  })

  it('warns about a logo narrower than 400 px', () => {
    expect(titles(399, 200)).toEqual(['Logo je užší, než doporučujeme'])
  })

  it('warns about a logo wider than 6 : 1', () => {
    expect(titles(1201, 200)).toEqual(['Logo je hodně široké'])
    expect(get_logo_warnings({ width: 4000, height: 100 })[0].text).toContain('190 × 5 px')
  })

  it('warns about a logo taller than 1 : 2', () => {
    expect(titles(400, 801)).toEqual(['Logo je hodně vysoké'])
  })

  it('can give two warnings at once', () => {
    expect(titles(100, 3000)).toEqual(['Logo je užší, než doporučujeme', 'Logo je hodně vysoké'])
  })

  it('computes the size in the website box without enlarging', () => {
    expect(get_logo_box_size({ width: 760, height: 384 })).toEqual({ width: 190, height: 96 })
    expect(get_logo_box_size({ width: 100, height: 50 })).toEqual({ width: 100, height: 50 })
    expect(get_logo_box_size({ width: 100, height: 3000 })).toEqual({ width: 3, height: 96 })
  })
})

describe('funder errors', () => {
  it('explains why a funder with projects cannot be deleted', () => {
    expect(
      get_funder_delete_error_message(new ApiError('Funder is used by projects.', 409))
    ).toContain('Poskytovatel má projekty.')
  })

  it('translates the reason a logo was refused', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'file', message: 'File must be a PNG, WebP or JPEG image. Convert SVG to PNG.' },
    ])
    expect(get_logo_error_message('upload', error)).toBe(
      'Logo musí být obrázek PNG, WebP nebo JPEG. SVG převeďte na PNG.'
    )
    expect(get_logo_error_message('upload', new ApiError('Unavailable.', 503))).toContain(
      'nedostupné'
    )
  })
})
