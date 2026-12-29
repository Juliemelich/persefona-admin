import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  MEDIA_API_MESSAGES,
  MESSAGES,
  get_media_confirmation,
  get_media_error_message,
  get_media_field_errors,
  get_media_url_error,
  is_last_published,
  is_media_form_dirty,
  to_media_form,
  to_media_request,
  translate_media_message,
  validate_media_form,
  type MediaFormData,
} from './media-form'

const TODAY = '2026-12-29'
const COMPLETE: MediaFormData = {
  url: 'https://medium.example.test/rozhovor?id=1#cast',
  outlet: 'Testovací médium',
  title: 'Testovací titulek',
  date: '2026-12-01',
  kind: 'Rozhovor',
}

// Every message persefona-api `internal/mediaitems/validation.go` sends for a field. A new or
// reworded message there needs its translation here.
const FIELD_MESSAGES = [
  'Outlet is required.',
  'Title is required.',
  'Kind is required.',
  'Date is required.',
  'Address is required.',
  'Must not contain control characters.',
  'Date must be in the format YYYY-MM-DD.',
  'Date must be between 2005 and today.',
  'Address must start with https://.',
  'Address is not valid.',
  'This address is already in the list.',
  'Remove the working text marker before publishing.',
]

describe('validate_media_form', () => {
  it('needs every field, also for a draft', () => {
    expect(validate_media_form(COMPLETE, true, TODAY)).toEqual({})
    expect(validate_media_form(to_media_form(null), false, TODAY)).toEqual({
      url: MESSAGES.url_required,
      outlet: MESSAGES.outlet_required,
      title: MESSAGES.title_required,
      date: MESSAGES.date_required,
      kind: MESSAGES.kind_required,
    })
  })

  it.each(['MF DNES', 'DVTV'])('leaves the name %s as the medium writes it', (outlet) => {
    expect(validate_media_form({ ...COMPLETE, outlet }, true, TODAY)).toEqual({})
    expect(to_media_request({ ...COMPLETE, outlet }).outlet).toBe(outlet)
  })

  it.each(['2004-12-31', '2026-12-30'])('refuses the date %s', (date) => {
    expect(validate_media_form({ ...COMPLETE, date }, false, TODAY)).toEqual({
      date: MESSAGES.date_range,
    })
  })

  it('refuses long texts and, for the website, the marker', () => {
    const form = { ...COMPLETE, title: '[PRACOVNÍ TEXT] Test', outlet: 'x'.repeat(61) }
    expect(validate_media_form(form, false, TODAY)).toEqual({ outlet: MESSAGES.too_long(60) })
    expect(validate_media_form(form, true, TODAY).title).toBe(MESSAGES.marker)
  })
})

describe('get_media_url_error', () => {
  it.each([
    'https://example.test',
    'HTTPS://Example.test/A',
    ' https://www.example.test/a%20b?x=1#y ',
    'https://háčky.example.test/článek',
  ])('accepts %s', (url) => {
    expect(get_media_url_error(url)).toBe('')
  })

  it.each(['http://example.test', 'example.test', 'javascript:alert(1)', '//example.test'])(
    'wants https in %s',
    (url) => {
      expect(get_media_url_error(url)).toBe(MESSAGES.url_scheme)
    }
  )

  it.each([
    'https://',
    'https://localhost/a',
    'https://127.0.0.1/a',
    'https://example.test:8443/a',
    'https://medium.test@example.test/a',
    'https://-a.test',
    'https://example.test/a b',
    'https://example.test/a\\b',
    'https://example.test/a\nb',
    'https://exa%6dple.test/',
  ])('refuses %j', (url) => {
    expect(get_media_url_error(url)).toBe(MESSAGES.url_invalid)
  })

  it('refuses an address over the limit', () => {
    expect(get_media_url_error(`https://example.test/${'a'.repeat(2000)}`)).toBe(
      MESSAGES.too_long(2000)
    )
  })
})

describe('the form', () => {
  it('is not dirty after a change of spaces only', () => {
    expect(is_media_form_dirty({ ...COMPLETE, title: ' Testovací  titulek ' }, COMPLETE)).toBe(
      false
    )
    expect(is_media_form_dirty({ ...COMPLETE, kind: 'Reportáž' }, COMPLETE)).toBe(true)
  })
})

describe('taking an item off the website', () => {
  const published = { id: '1', status: 'published', title: 'Testovací titulek' } as const
  const draft = { id: '2', status: 'draft', title: 'Testovací koncept' } as const

  it('knows the last published one', () => {
    expect(is_last_published(published, [published, draft])).toBe(true)
    expect(is_last_published(published, [published, { ...published, id: '3' }])).toBe(false)
    expect(is_last_published(draft, [draft])).toBe(false)
  })

  it.each(['unpublish', 'delete'] as const)('warns before the section goes: %s', (action) => {
    expect(get_media_confirmation(action, published, true).text).toContain('zmizí celá část')
    expect(get_media_confirmation(action, published, false).text).not.toContain('celá část')
  })

  it('does not say a draft is on the website', () => {
    expect(get_media_confirmation('delete', draft, false).text).not.toContain('z webu')
  })
})

describe('messages of the API', () => {
  it('are all in Czech', () => {
    expect(Object.keys(MEDIA_API_MESSAGES).sort()).toEqual([...FIELD_MESSAGES].sort())
    expect(translate_media_message('Must not exceed 60 characters.')).toBe(
      'Může mít nejvýše 60 znaků.'
    )
  })

  it('never show an unknown English one', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'url', message: 'Something new.' },
    ])
    expect(get_media_field_errors(error)).toEqual({ url: 'Zkontrolujte tento údaj.' })
  })

  it.each([
    [404, 'Item not found.'],
    [400, 'Invalid item ID.'],
    [409, 'Item is already published.'],
    [409, 'Item is not published.'],
  ])('%i %s has its own text', (status, message) => {
    const text = get_media_error_message(new ApiError(message, status))
    expect(text).not.toBe(message)
    expect(text).not.toContain('Pokud se chyba opakuje')
  })
})
