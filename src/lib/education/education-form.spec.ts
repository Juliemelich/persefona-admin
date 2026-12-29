import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import type { AdminEducationPage } from '../../types/education'
import {
  EDUCATION_API_MESSAGES,
  MESSAGES,
  get_education_error_message,
  get_education_field_errors,
  to_education_form,
  to_education_patch,
  translate_education_message,
  validate_education_form,
} from './education-form'

const PAGE: AdminEducationPage = {
  status: 'draft',
  steps: [
    { title: 'První', text: 'Text' },
    { title: 'Druhá', text: 'Text' },
  ],
  photo_url: 'https://api.example.test/md.jpg',
  photo_url_large: 'https://api.example.test/lg.jpg',
  photo_alt: 'Učebna',
  published_at: null,
  created_at: '',
  updated_at: '',
}
const DRAFT = { has_photo: true, is_public: false, is_published: false }
const PUBLIC = { ...DRAFT, is_public: true }

// Every message of persefona-api `internal/educationpage` that reaches a field of the form. A new or
// reworded message there needs its translation here.
const FIELD_MESSAGES = [
  'Must not be null.',
  'Title is required.',
  'Text is required.',
  'Duplicate title.',
  'Alt text is required for the photo.',
  'Alt text can be saved only with a photo.',
  'Add at least one item or a photo before publishing.',
  'A published page needs at least one item or a photo.',
  'Remove the working text marker before publishing.',
]

describe('to_education_patch', () => {
  it('sends nothing for an untouched form, or one that differs only in spaces', () => {
    const form = to_education_form(PAGE)
    expect(to_education_patch(form, PAGE)).toEqual({})
    form.steps[0].title = '  První '
    form.photo_alt = 'Učebna '
    expect(to_education_patch(form, PAGE)).toEqual({})
  })

  it('sends the whole list after a change of order and the changed description', () => {
    const form = to_education_form(PAGE)
    form.steps.reverse()
    form.photo_alt = 'Jiná učebna'
    expect(to_education_patch(form, PAGE)).toEqual({
      steps: [
        { title: 'Druhá', text: 'Text' },
        { title: 'První', text: 'Text' },
      ],
      photo_alt: 'Jiná učebna',
    })
  })

  it('leaves out the description of a photo that is not uploaded yet', () => {
    const page = { ...PAGE, photo_url: null, photo_alt: '' }
    expect(to_education_patch({ ...to_education_form(page), photo_alt: 'Učebna' }, page)).toEqual(
      {}
    )
  })
})

describe('validate_education_form', () => {
  const form_with = (steps: { title: string; text: string }[], photo_alt = 'Učebna') =>
    to_education_form({ ...PAGE, steps, photo_alt })

  it('checks every item and the description', () => {
    const form = form_with(
      [
        { title: '', text: '' },
        { title: 'x'.repeat(61), text: 'x'.repeat(401) },
        { title: 'Název', text: 'Text' },
        { title: ' NÁZEV ', text: 'Text' },
      ],
      ' '
    )
    expect(validate_education_form(form, DRAFT)).toEqual({
      'steps[0].title': MESSAGES.title_required,
      'steps[0].text': MESSAGES.text_required,
      'steps[1].title': MESSAGES.too_long(60),
      'steps[1].text': MESSAGES.too_long(400),
      'steps[3].title': MESSAGES.title_duplicate,
      photo_alt: MESSAGES.alt_required,
    })
  })

  it('refuses the marker only for a public page', () => {
    const form = form_with([{ title: 'Název', text: '[PRACOVNÍ TEXT] Text' }])
    expect(validate_education_form(form, DRAFT)).toEqual({})
    expect(validate_education_form(form, PUBLIC)).toEqual({ 'steps[0].text': MESSAGES.marker })
  })

  it('needs an item or a photo for a public page', () => {
    const form = form_with([])
    expect(validate_education_form(form, PUBLIC)).toEqual({})
    expect(validate_education_form(form, { ...PUBLIC, has_photo: false })).toEqual({
      steps: MESSAGES.content_needed,
    })
    expect(
      validate_education_form(form, { has_photo: false, is_public: true, is_published: true })
    ).toEqual({ steps: MESSAGES.content_published })
  })
})

describe('messages of the API', () => {
  it('are all in Czech', () => {
    expect(Object.keys(EDUCATION_API_MESSAGES).sort()).toEqual([...FIELD_MESSAGES].sort())
    expect(translate_education_message('Must not exceed 60 characters.')).toBe(
      'Může mít nejvýše 60 znaků.'
    )
    expect(translate_education_message('Must not contain more than 8 items.')).toBe(
      'Seznam může mít nejvýše 8 položek.'
    )
  })

  it('never show an unknown English one', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'steps[1].text', message: 'Something new.' },
    ])
    expect(get_education_field_errors(error)).toEqual({
      'steps[1].text': 'Zkontrolujte tento údaj.',
    })
    expect(get_education_error_message(new ApiError('Something new.', 500))).not.toContain('new')
  })

  it.each(['Education page is already published.', 'Education page is not published.'])(
    '%s has its own text',
    (message) => {
      expect(get_education_error_message(new ApiError(message, 409))).toContain('Obnovte stránku')
    }
  )
})
