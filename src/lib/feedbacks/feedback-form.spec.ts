import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import type { AdminCourseFeedback } from '../../types/education'
import {
  FEEDBACK_API_MESSAGES,
  MESSAGES,
  get_feedback_confirmation,
  get_feedback_error_message,
  get_feedback_field_errors,
  get_feedback_order_error,
  get_feedback_places,
  get_today,
  is_feedback_form_dirty,
  shorten_quote,
  to_feedback_form,
  to_feedback_request,
  translate_feedback_message,
  validate_feedback_form,
  type FeedbackFormData,
} from './feedback-form'

const TODAY = '2026-12-29'
const COMPLETE: FeedbackFormData = {
  quote: 'Testovací záznam, není to citace',
  signature: 'testovací podpis',
  course: 'Testovací kurz',
  consent_given_on: '2026-12-01',
  consent_form: 'paper',
  consent_confirmed: true,
}
const EMPTY = to_feedback_form(null)

// Every message persefona-api `internal/coursefeedbacks/validation.go` sends for a field. A new or
// reworded message there needs its translation here.
const FIELD_MESSAGES = [
  'Quote is required.',
  'Date must be in the format YYYY-MM-DD.',
  'Date must be between 2005 and today.',
  'Form must be paper, email or online_form.',
  'Date of the consent is required.',
  'Form of the consent is required.',
  'Signature is required for publishing.',
  'Course is required for publishing.',
  'Confirm the written consent to exactly this text.',
  'The text changed. Confirm the written consent to the new wording.',
  'Must list every feedback exactly once.',
  'Must not contain control characters.',
  'Remove the working text marker before publishing.',
]

describe('validate_feedback_form', () => {
  it('needs only the quote for a draft', () => {
    expect(validate_feedback_form(EMPTY, false, TODAY)).toEqual({ quote: MESSAGES.quote_required })
    expect(validate_feedback_form({ ...EMPTY, quote: 'Test' }, false, TODAY)).toEqual({})
  })

  it('needs every text and the whole consent for the website', () => {
    expect(validate_feedback_form(COMPLETE, true, TODAY)).toEqual({})
    expect(validate_feedback_form(EMPTY, true, TODAY)).toEqual({
      quote: MESSAGES.quote_required,
      signature: MESSAGES.signature_required,
      course: MESSAGES.course_required,
      consent_given_on: MESSAGES.date_required,
      consent_form: MESSAGES.form_required,
      consent_confirmed: MESSAGES.consent_required,
    })
  })

  it('needs the date and the form once the consent is confirmed, also for a draft', () => {
    const form = { ...EMPTY, quote: 'Test', consent_confirmed: true }
    expect(Object.keys(validate_feedback_form(form, false, TODAY))).toEqual([
      'consent_given_on',
      'consent_form',
    ])
  })

  it.each(['2004-12-31', '2026-12-30', '0026-12-01'])('refuses the date %s', (date) => {
    const form = { ...COMPLETE, consent_given_on: date }
    expect(validate_feedback_form(form, false, TODAY)).toEqual({
      consent_given_on: MESSAGES.date_range,
    })
  })

  it('refuses long texts and, for the website, the marker', () => {
    const form = { ...COMPLETE, quote: '[PRACOVNÍ TEXT] Test', signature: 'x'.repeat(81) }
    expect(validate_feedback_form(form, false, TODAY)).toEqual({ signature: MESSAGES.too_long(80) })
    expect(validate_feedback_form(form, true, TODAY).quote).toBe(MESSAGES.marker)
  })
})

describe('the form', () => {
  it('is not dirty after a change of spaces only', () => {
    expect(is_feedback_form_dirty({ ...COMPLETE, quote: ` ${COMPLETE.quote}\n` }, COMPLETE)).toBe(
      false
    )
    expect(is_feedback_form_dirty({ ...COMPLETE, consent_confirmed: false }, COMPLETE)).toBe(true)
  })

  it('sends an empty date as null', () => {
    expect(to_feedback_request(EMPTY).consent_given_on).toBeNull()
  })

  it('confirms the consent only when it was ticked now', () => {
    expect(to_feedback_request(COMPLETE)).not.toHaveProperty('confirm_consent')
    expect(to_feedback_request(COMPLETE, true).confirm_consent).toBe(true)
    expect(to_feedback_request({ ...COMPLETE, consent_confirmed: false }).confirm_consent).toBe(
      false
    )
  })

  it('knows today in the local time', () => {
    expect(get_today(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
  })
})

describe('the list', () => {
  it('puts the first six published feedbacks on the website and skips drafts', () => {
    const statuses = ['published', 'draft', ...Array(6).fill('published')] as (
      'draft' | 'published'
    )[]
    const places = get_feedback_places(
      statuses.map((status, index) => ({ id: `${index}`, status }))
    )
    expect([...places.values()]).toEqual([
      'on_website',
      'draft',
      ...Array(5).fill('on_website'),
      'does_not_fit',
    ])
  })

  it('shortens a long quote', () => {
    expect(shorten_quote('Krátký text')).toBe('Krátký text')
    expect(shorten_quote('x'.repeat(400))).toBe(`${'x'.repeat(80)}…`)
  })
})

describe('get_feedback_confirmation', () => {
  const feedback = { ...COMPLETE, id: '7', status: 'published' } as unknown as AdminCourseFeedback

  it('tells hiding and withdrawing the consent apart', () => {
    const hide = get_feedback_confirmation('unpublish', feedback)
    expect(hide.text).toContain('dočasné skrytí')
    expect(hide.text).toContain('„Odvolat souhlas a smazat“')
    const withdraw = get_feedback_confirmation('delete', feedback)
    expect(withdraw.text).toContain('nepůjdou obnovit')
    expect(withdraw.text).toContain('„Stáhnout z webu“')
    expect(withdraw.note?.items.join(' ')).toContain('č. 7')
    expect(get_feedback_confirmation('delete', { id: '7', status: 'draft' }).text).not.toContain(
      'Stáhnout'
    )
  })

  it('does not repeat the quote', () => {
    for (const action of ['unpublish', 'delete'] as const) {
      expect(JSON.stringify(get_feedback_confirmation(action, feedback))).not.toContain('Testovací')
    }
  })
})

describe('messages of the API', () => {
  it('are all in Czech', () => {
    expect(Object.keys(FEEDBACK_API_MESSAGES).sort()).toEqual([...FIELD_MESSAGES].sort())
    expect(translate_feedback_message('Must not exceed 400 characters.')).toBe(
      'Může mít nejvýše 400 znaků.'
    )
  })

  it('never show an unknown English one', () => {
    const error = new ApiValidationError('Validation failed.', [
      { field: 'ids', message: 'Something new.' },
    ])
    expect(get_feedback_field_errors(error)).toEqual({ ids: 'Zkontrolujte tento údaj.' })
    expect(get_feedback_order_error(error)).not.toContain('Something')
  })

  it.each([
    [404, 'Feedback not found.'],
    [400, 'Invalid feedback ID.'],
    [409, 'Feedback is already published.'],
    [409, 'Feedback is not published.'],
    [409, 'Feedback list changed; reload and try again.'],
  ])('%i %s has its own text', (status, message) => {
    const text = get_feedback_error_message(new ApiError(message, status))
    expect(text).not.toBe(message)
    expect(text).not.toContain('Pokud se chyba opakuje')
  })
})
