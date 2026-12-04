import { describe, expect, it } from 'vitest'
import { ApiValidationError } from '$lib/errors'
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
    reading_minutes: '3',
    cover_image_alt: '',
    ...overrides,
  }
}

const NO_ERRORS = {
  title: '',
  perex: '',
  content_html: '',
  reading_minutes: '',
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

  it.each([
    ['', 'Zadejte dobu čtení.'],
    ['0', 'Doba čtení musí být alespoň 1 minuta.'],
    ['-1', 'Doba čtení musí být celé číslo minut.'],
    ['1.5', 'Doba čtení musí být celé číslo minut.'],
    ['abc', 'Doba čtení musí být celé číslo minut.'],
    ['2147483648', 'Doba čtení je příliš dlouhá.'],
  ])('rejects reading minutes %j', (reading_minutes, message) => {
    expect(validate_article_form(make_form({ reading_minutes })).reading_minutes).toBe(message)
  })

  it('accepts reading minutes with surrounding whitespace', () => {
    expect(validate_article_form(make_form({ reading_minutes: ' 12 ' })).reading_minutes).toBe('')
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
      'Před publikováním popište obrázek pro čtenáře, kteří ho neuvidí.'
    )
    expect(get_cover_alt_error(make_form({ cover_image_alt: 'Kočka na okně' }), true)).toBe('')
  })

  it('needs no alt text without a cover', () => {
    expect(get_cover_alt_error(make_form({ cover_image_alt: '' }), false)).toBe('')
  })
})

describe('to_article_request', () => {
  it('trims the text fields, keeps the HTML and sends reading minutes as a number', () => {
    expect(
      to_article_request(
        make_form({
          title: ' Název ',
          perex: ' Perex. ',
          reading_minutes: ' 12 ',
          cover_image_alt: ' Kočka na okně ',
        })
      )
    ).toEqual({
      title: 'Název',
      perex: 'Perex.',
      content_html: '<p>Obsah článku.</p>',
      reading_minutes: 12,
      cover_image_alt: 'Kočka na okně',
    })
  })

  it('sends no slug', () => {
    expect(Object.keys(to_article_request(make_form())).sort()).toEqual([
      'content_html',
      'cover_image_alt',
      'perex',
      'reading_minutes',
      'title',
    ])
  })
})

describe('get_server_field_errors', () => {
  it('maps API field errors to Czech messages on the matching fields', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'title', message: 'Title must not exceed 300 characters.' },
      { field: 'reading_minutes', message: 'Reading minutes must be greater than 0.' },
    ])

    expect(get_server_field_errors(error)).toEqual({
      ...NO_ERRORS,
      title: 'Název může mít nejvýše 300 znaků.',
      reading_minutes: 'Doba čtení musí být alespoň 1 minuta.',
    })
  })

  it('puts an API error on the cover alt text onto that field', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'cover_image_alt', message: 'Cover image alt is required.' },
    ])

    expect(get_server_field_errors(error).cover_image_alt).toBe('Cover image alt is required.')
  })

  it('keeps an unknown API message as it is', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'perex', message: 'Something new.' },
    ])

    expect(get_server_field_errors(error).perex).toBe('Something new.')
  })
})
