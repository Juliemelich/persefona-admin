import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import { get_action_confirmation, get_action_error_message } from './article-actions'

describe('get_action_confirmation', () => {
  it('asks nothing before publishing', () => {
    expect(get_action_confirmation('publish', 'Článek')).toBeNull()
  })

  it('names the article and the public site before taking it off the site', () => {
    const confirmation = get_action_confirmation('unpublish', 'Jarní výsadba')
    expect(confirmation?.confirm_label).toBe('Stáhnout z webu')
    const text = confirmation?.text
    expect(text).toContain('„Jarní výsadba“')
    expect(text).toContain('z webu')
  })

  it('names the article and warns that deleting cannot be undone here', () => {
    const confirmation = get_action_confirmation('delete', 'Jarní výsadba')
    expect(confirmation?.confirm_label).toBe('Smazat')
    const text = confirmation?.text
    expect(text).toContain('„Jarní výsadba“')
    expect(text).toContain('nepůjde obnovit')
  })
})

describe('get_action_error_message', () => {
  it.each([
    ['publish', new ApiValidationError('Validation failed.', []), 'chybí povinný obsah'],
    [
      'publish',
      new ApiValidationError('Validation failed.', [
        { field: 'perex', message: 'Remove the working text marker before publishing.' },
      ]),
      'Článek obsahuje pracovní text',
    ],
    ['publish', new ApiError('Article is already published.', 409), 'už je zveřejněný'],
    ['unpublish', new ApiError('Article is not published.', 409), 'už není zveřejněný'],
    ['delete', new ApiError('Article not found.', 404), 'už neexistuje'],
    ['publish', new ApiError('Unauthorized.', 401), 'Přihlášení vypršelo'],
    ['unpublish', new TypeError('Failed to fetch'), 'připojení k internetu'],
    ['delete', new ApiError('Internal server error.', 500), 'Zkuste to prosím znovu'],
  ] as const)('explains a failed %s (%#)', (action, error, text) => {
    expect(get_action_error_message(action, error)).toContain(text)
  })
})
