import { describe, expect, it } from 'vitest'
import { ApiValidationError } from '$lib/errors'
import {
  format_years,
  get_project_delete_confirmation,
  get_project_field_errors,
  is_project_form_dirty,
  to_project_request,
  validate_project_form,
  type ProjectFormData,
} from './project-form'
import type { AdminProject } from '../../types/support'

const FORM: ProjectFormData = {
  title: 'Projekt',
  perex: 'Popis.',
  starts_on: '2026-01-01',
  ends_on: '',
  funder_id: '',
}

const PROJECT: AdminProject = {
  id: '12',
  title: 'Projekt',
  perex: 'Popis.',
  starts_on: '2026-01-01',
  ends_on: null,
  funder_id: null,
  funder_name: null,
  years: [],
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
}

describe('project form', () => {
  it('accepts a complete project without an end or a funder', () => {
    expect(validate_project_form(FORM)).toEqual({})
  })

  it('requires the title, the perex and the start', () => {
    expect(validate_project_form({ ...FORM, title: ' ', perex: '', starts_on: '' })).toEqual({
      title: 'Vyplňte název projektu.',
      perex: 'Vyplňte popis projektu. Bez něj by karta na webu byla prázdná.',
      starts_on: 'Vyplňte začátek projektu.',
    })
  })

  it('limits the title to 200 and the perex to 600 characters', () => {
    const errors = validate_project_form({
      ...FORM,
      title: 'a'.repeat(201),
      perex: 'b'.repeat(601),
    })
    expect(errors.title).toContain('200')
    expect(errors.perex).toContain('600')
  })

  it('checks the dates and the period', () => {
    expect(validate_project_form({ ...FORM, starts_on: '1989-12-31' }).starts_on).toBe(
      'Datum musí být mezi lety 1990 a 2100.'
    )
    expect(validate_project_form({ ...FORM, ends_on: '2025-12-31' }).ends_on).toBe(
      'Konec nesmí být před začátkem projektu.'
    )
    expect(validate_project_form({ ...FORM, ends_on: '2026-01-01' })).toEqual({})
  })

  it('sends an empty end and no funder as null', () => {
    expect(to_project_request({ ...FORM, title: ' Projekt ' })).toEqual({
      title: 'Projekt',
      perex: 'Popis.',
      starts_on: '2026-01-01',
      ends_on: null,
      funder_id: null,
    })
    expect(to_project_request({ ...FORM, ends_on: '2026-12-31', funder_id: '3' })).toMatchObject({
      ends_on: '2026-12-31',
      funder_id: '3',
    })
  })

  it('is dirty only after a change', () => {
    expect(is_project_form_dirty(FORM, PROJECT)).toBe(false)
    expect(is_project_form_dirty({ ...FORM, funder_id: '3' }, PROJECT)).toBe(true)
  })
})

describe('deleting a project', () => {
  it('names the years it disappears from', () => {
    expect(get_project_delete_confirmation({ ...PROJECT, years: [2025, 2026] }).text).toContain(
      'Zmizí z let 2025 a 2026'
    )
    expect(get_project_delete_confirmation({ ...PROJECT, years: [2026] }).text).toContain(
      'Zmizí z roku 2026'
    )
    expect(get_project_delete_confirmation(PROJECT).text).toContain('není zařazený v žádném roce')
  })

  it('joins the years in Czech', () => {
    expect(format_years([2024, 2025, 2026])).toBe('2024, 2025 a 2026')
    expect(format_years([2026])).toBe('2026')
  })
})

describe('working text marker', () => {
  it('points at the funder when the marker is in its record', () => {
    const message = 'Remove the working text marker before publishing.'
    const errors = get_project_field_errors(
      new ApiValidationError('Validation failed.', [
        { field: 'perex', message },
        { field: 'funder_id', message },
      ])
    )
    expect(errors.perex).toContain('smažte značku [PRACOVNÍ TEXT]')
    expect(errors.funder_id).toContain('v seznamu poskytovatelů')
  })
})
