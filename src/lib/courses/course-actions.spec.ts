import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  get_course_action_error_message,
  get_course_confirmation,
  get_order_error_message,
  is_outdated_order_error,
} from './course-actions'

describe('course actions', () => {
  it('asks before taking a course off the site or deleting it, never before publishing', () => {
    expect(get_course_confirmation('publish', 'Kurz')).toBeNull()
    expect(get_course_confirmation('unpublish', 'Kurz')?.confirm_label).toBe('Stáhnout z webu')
    expect(get_course_confirmation('delete', 'Kurz')?.text).toContain('„Kurz“')
  })

  it('explains a publish of an incomplete course and a conflict', () => {
    expect(
      get_course_action_error_message('publish', new ApiValidationError('Validation failed.', []))
    ).toBe('Kurzu chybí povinný obsah. Doplňte zvýrazněná pole a zkuste to znovu.')
    expect(
      get_course_action_error_message('unpublish', new ApiError('Course is not published.', 409))
    ).toBe('Kurz už není zveřejněný. Mohl ho mezitím stáhnout někdo jiný.')
  })

  it('names the working text instead of missing content', () => {
    const marked = new ApiValidationError('Validation failed.', [
      { field: 'lead', message: 'Remove the working text marker before publishing.' },
    ])
    expect(get_course_action_error_message('publish', marked)).toBe(
      'Kurz obsahuje pracovní text. Dokončete ho, smažte značku [PRACOVNÍ TEXT] nebo [WORKING DRAFT] a zkuste to znovu.'
    )
  })

  it('treats a rejected order as an outdated list', () => {
    const changed = new ApiError('Course list changed; reload and try again.', 409)
    const malformed = new ApiValidationError('Validation failed.', [
      { field: 'ids', message: 'Must list every course exactly once.' },
    ])

    expect(is_outdated_order_error(changed)).toBe(true)
    expect(is_outdated_order_error(malformed)).toBe(true)
    expect(is_outdated_order_error(new ApiError('Internal server error.', 500))).toBe(false)
    expect(get_order_error_message(changed)).toContain('Seznam kurzů se mezitím změnil.')
    expect(get_order_error_message(new TypeError('Failed to fetch'))).toBe(
      'Zkontrolujte připojení k internetu a zkuste to znovu.'
    )
  })
})
