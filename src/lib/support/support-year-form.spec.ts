import { describe, expect, it } from 'vitest'
import { ApiError, ApiValidationError } from '$lib/errors'
import {
  get_remove_project_confirmation,
  get_support_year_action_error_message,
  get_support_year_confirmation,
  is_hidden_on_web,
  validate_support_year_form,
} from './support-year-form'
import type { AdminSupportYear } from '../../types/support'

const YEAR: AdminSupportYear = {
  id: '4',
  year: 2026,
  intro: '',
  status: 'published',
  published_at: '2026-12-01T10:00:00Z',
  projects: [],
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}

describe('support year form', () => {
  it('accepts 2005 up to next year', () => {
    expect(validate_support_year_form({ year: 2005, intro: '' }, 2027)).toEqual({})
    expect(validate_support_year_form({ year: 2027, intro: '' }, 2027)).toEqual({})
  })

  it('refuses a missing year or one out of range', () => {
    expect(validate_support_year_form({ year: null, intro: '' }, 2027).year).toBe('Vyplňte rok.')
    for (const year of [2004, 2028, 2026.5]) {
      expect(validate_support_year_form({ year, intro: '' }, 2027).year).toBe(
        'Rok musí být celé číslo od 2005 do 2027.'
      )
    }
  })

  it('limits the intro to 1000 characters', () => {
    expect(validate_support_year_form({ year: 2026, intro: 'a'.repeat(1001) }, 2027).intro).toBe(
      'Úvod může mít nejvýše 1000 znaků.'
    )
  })
})

describe('a published year without projects', () => {
  it('is hidden on the website', () => {
    expect(is_hidden_on_web(YEAR)).toBe(true)
    expect(is_hidden_on_web({ ...YEAR, status: 'draft' })).toBe(false)
    expect(
      is_hidden_on_web({
        ...YEAR,
        projects: [
          { id: '1', title: 'P', starts_on: '2026-01-01', ends_on: null, funder_name: null },
        ],
      })
    ).toBe(false)
  })

  it('warns before its last project is removed', () => {
    expect(get_remove_project_confirmation('P', 2026, true).text).toContain(
      'rok pak na webu nebude vidět'
    )
    expect(get_remove_project_confirmation('P', 2026, false).text).not.toContain('nebude vidět')
  })
})

describe('support year actions', () => {
  it('asks before taking a year off the website or deleting it', () => {
    expect(get_support_year_confirmation('publish', 2026)).toBeNull()
    expect(get_support_year_confirmation('unpublish', 2026)?.confirm_label).toBe('Stáhnout z webu')
    expect(get_support_year_confirmation('delete', 2026)?.text).toContain(
      'Projekty zůstanou v seznamu projektů'
    )
  })

  it('names the working texts that keep the year off the website', () => {
    const message = 'Remove the working text marker before publishing.'
    const marked = new ApiValidationError('Validation failed.', [
      { field: 'intro', message },
      { field: 'projects[1].title', message },
      { field: 'projects[1].funder_logo_alt', message },
    ])
    const text = get_support_year_action_error_message('publish', marked, [
      { title: 'Alfa' },
      { title: 'Beta' },
    ])
    expect(text).toContain('Rok obsahuje pracovní text.')
    expect(text).toContain('Kde je: úvod roku; projekt Beta (název, text loga poskytovatele).')
  })

  it('explains the errors in Czech', () => {
    const empty = new ApiValidationError('Validation failed.', [
      { field: 'projects', message: 'Add at least one project before publishing.' },
    ])
    expect(get_support_year_action_error_message('publish', empty)).toContain('nemá žádný uložený')
    expect(
      get_support_year_action_error_message('publish', new ApiError('Already published.', 409))
    ).toContain('už je zveřejněný')
  })
})
