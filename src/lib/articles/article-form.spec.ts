import { describe, expect, it } from 'vitest'
import { ApiValidationError } from '$lib/errors'
import { UNSTABLE_HTML_MESSAGE } from '$lib/richtext-messages'
import {
  get_cover_alt_error,
  get_server_field_errors,
  is_article_form_valid,
  to_article_request,
  validate_article_form,
  type ArticleFormData,
} from './article-form'

function make_form(overrides: Partial<ArticleFormData> = {}): ArticleFormData {
  return {
    title: 'Název',
    perex: 'Perex článku.',
    content_html: '<p>Obsah článku.</p>',
    cover_image_alt: '',
    ...overrides,
  }
}

const NO_ERRORS = {
  title: '',
  perex: '',
  content_html: '',
  cover_image_alt: '',
}

describe('validate_article_form', () => {
  it('accepts a complete form', () => {
    const errors = validate_article_form(make_form())

    expect(errors).toEqual(NO_ERRORS)
    expect(is_article_form_valid(errors)).toBe(true)
  })

  it('requires title, perex and content', () => {
    const errors = validate_article_form(
      make_form({ title: '  ', perex: '\n', content_html: '<p></p>' })
    )

    expect(errors).toEqual({
      ...NO_ERRORS,
      title: 'Zadejte název.',
      perex: 'Zadejte perex.',
      content_html: 'Napište obsah článku.',
    })
    expect(is_article_form_valid(errors)).toBe(false)
  })

  it('treats content with markup but no visible text as empty', () => {
    expect(
      validate_article_form(make_form({ content_html: '<h2>&nbsp;</h2><p><strong> </strong></p>' }))
        .content_html
    ).toBe('Napište obsah článku.')
  })

  it('applies the API length limits in characters', () => {
    expect(validate_article_form(make_form({ title: 'ž'.repeat(300) })).title).toBe('')
    expect(validate_article_form(make_form({ title: 'ž'.repeat(301) })).title).toBe(
      'Název může mít nejvýše 300 znaků.'
    )
    expect(validate_article_form(make_form({ perex: '😀'.repeat(2000) })).perex).toBe('')
    expect(validate_article_form(make_form({ perex: 'p'.repeat(2001) })).perex).toBe(
      'Perex může mít nejvýše 2000 znaků.'
    )
  })

  it('saves without cover alt text, which only publishing needs', () => {
    expect(is_article_form_valid(validate_article_form(make_form({ cover_image_alt: '' })))).toBe(
      true
    )
  })
})

describe('get_cover_alt_error', () => {
  it('requires alt text once the article has a cover', () => {
    expect(get_cover_alt_error(make_form({ cover_image_alt: ' ' }), true)).toBe(
      'Před zveřejněním popište obrázek pro čtenáře, kteří ho neuvidí.'
    )
    expect(get_cover_alt_error(make_form({ cover_image_alt: 'Kočka na okně' }), true)).toBe('')
  })

  it('needs no alt text without a cover', () => {
    expect(get_cover_alt_error(make_form({ cover_image_alt: '' }), false)).toBe('')
  })
})

describe('to_article_request', () => {
  it('trims the text fields and keeps the HTML', () => {
    expect(
      to_article_request(
        make_form({ title: ' Název ', perex: ' Perex. ', cover_image_alt: ' Kočka na okně ' })
      )
    ).toEqual({
      title: 'Název',
      perex: 'Perex.',
      content_html: '<p>Obsah článku.</p>',
      cover_image_alt: 'Kočka na okně',
    })
  })

  // The API computes the reading time from the content on every write.
  it('sends no slug and no reading time', () => {
    expect(Object.keys(to_article_request(make_form())).sort()).toEqual([
      'content_html',
      'cover_image_alt',
      'perex',
      'title',
    ])
  })
})

describe('get_server_field_errors', () => {
  it('maps API field errors to Czech messages on the matching fields', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'title', message: 'Title must not exceed 300 characters.' },
    ])

    expect(get_server_field_errors(error)).toEqual({
      ...NO_ERRORS,
      title: 'Název může mít nejvýše 300 znaků.',
    })
  })

  it('ignores an API error on a field the form does not have', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'reading_minutes', message: 'Reading minutes must be greater than 0.' },
    ])

    expect(get_server_field_errors(error)).toEqual(NO_ERRORS)
  })

  it('puts an API error on the cover alt text onto that field, in Czech', () => {
    const error = new ApiValidationError('Validation failed.', [
      {
        field: 'cover_image_alt',
        message: 'Cover image alt text is required for publishing an article with a cover image.',
      },
    ])

    expect(get_server_field_errors(error).cover_image_alt).toBe(
      'Před zveřejněním popište obrázek pro čtenáře, kteří ho neuvidí.'
    )
  })

  it('explains formatting the API could not repair', () => {
    const error = new ApiValidationError('Validation failed.', [
      {
        field: 'content_html',
        message:
          'The formatting is broken and could not be repaired. Remove the formatting and try again.',
      },
    ])

    expect(get_server_field_errors(error).content_html).toBe(UNSTABLE_HTML_MESSAGE)
  })

  it('gives an unknown API message its field’s general Czech text', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'perex', message: 'Something new.' },
    ])

    expect(get_server_field_errors(error).perex).toBe('Zkontrolujte perex.')
  })
})

describe('working text marker', () => {
  it.each(['title', 'perex', 'content_html', 'cover_image_alt'] as const)(
    'explains the marker at %s',
    (field) => {
      const error = new ApiValidationError('Validation failed.', [
        { field: field, message: 'Remove the working text marker before publishing.' },
      ])
      expect(get_server_field_errors(error)[field]).toContain('smažte značku [PRACOVNÍ TEXT]')
    }
  )
})
