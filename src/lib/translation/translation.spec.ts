import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  TRANSLATION_MESSAGES,
  get_translation_error_message,
  get_translation_look,
  has_working_draft_marker,
  has_working_text_marker,
  translate_translation_message,
} from './translation'

describe('has_working_text_marker', () => {
  it.each(['[PRACOVNÍ TEXT] x', 'a [pracovní\u00a0text]'])('finds the marker in %j', (text) => {
    expect(has_working_text_marker(text)).toBe(true)
  })
  it.each(['', 'pracovní text', '[WORKING DRAFT]'])('finds none in %j', (text) => {
    expect(has_working_text_marker(text)).toBe(false)
  })
})

describe('get_translation_look', () => {
  it.each([
    ['missing', false, 'missing', 'Chybí'],
    ['draft', false, 'draft', 'Koncept'],
    ['draft', true, 'outdated', 'Koncept, k aktualizaci'],
    ['published', false, 'published', 'Publikováno'],
    ['published', true, 'outdated', 'Publikováno, k aktualizaci'],
  ] as const)('%s, outdated %s', (status, is_outdated, look, label) => {
    expect(get_translation_look({ status, is_outdated })).toEqual({ look, label })
  })
})

describe('has_working_draft_marker', () => {
  // The cases of `TestHasWorkingDraftMarker` in persefona-api.
  it.each([
    '[WORKING DRAFT]',
    'Text [working draft] text',
    '[WORKING\u00a0DRAFT]',
    '[ WORKING \n DRAFT ]',
  ])('finds it in %j', (text) => {
    expect(has_working_draft_marker(text)).toBe(true)
  })

  it.each(['', 'a working draft of the law', '[draft]'])('does not find it in %j', (text) => {
    expect(has_working_draft_marker(text)).toBe(false)
  })
})

describe('API messages', () => {
  it('translates the field messages every translation shares', () => {
    expect(translate_translation_message('Remove the working text marker before publishing.')).toBe(
      TRANSLATION_MESSAGES.marker
    )
    expect(translate_translation_message('Field is required.')).toBe(TRANSLATION_MESSAGES.required)
    expect(translate_translation_message('Something new.')).toBeUndefined()
  })

  it.each([
    [400, 'Unsupported language.', /jazyk/],
    [404, 'Translation not found.', /už neexistuje/],
    [404, 'Translation not available.', /zatím není publikovaný/],
    [409, 'Translation is already published.', /už je publikovaný/],
    [409, 'Translation is not published.', /už není publikovaný/],
    [401, 'Unauthorized', /Přihlášení vypršelo/],
    [500, 'Internal server error', /Zkuste to prosím znovu/],
  ])('explains %i %s', (status, message, expected) => {
    expect(get_translation_error_message(new ApiError(message, status))).toMatch(expected)
  })

  it('explains refused fields and a lost connection', () => {
    expect(get_translation_error_message(new ApiValidationError('x', []))).toMatch(/Opravte/)
    expect(get_translation_error_message(new TypeError('x'))).toMatch(/připojení/)
  })
})
