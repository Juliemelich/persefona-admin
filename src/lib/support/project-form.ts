import type { ConfirmationRequest } from '$lib/confirmation.svelte'
import { ApiValidationError } from '$lib/errors'
import { API_MARKER_MESSAGE } from '$lib/translation/translation'
import type { ProjectRequest } from '../../types/api'
import type { AdminProject } from '../../types/support'
import { get_support_common_error, get_support_field_errors } from './support-messages'

// `maxProjectTitleLength` and `maxProjectPerexLength` in persefona-api. The title is the heading
// of the website card, set beside the logo.
export const PROJECT_LIMITS = { title: 200, perex: 600 } as const

// The date range the API accepts (`support.minDate` and `maxDate`).
export const MIN_PROJECT_DATE = '1990-01-01'
export const MAX_PROJECT_DATE = '2100-12-31'

// Dates as the date fields give them: `YYYY-MM-DD`, or '' while empty. `funder_id` is '' for none.
export type ProjectFormData = {
  title: string
  perex: string
  starts_on: string
  ends_on: string
  funder_id: string
}

export type ProjectFormErrors = Partial<Record<keyof ProjectFormData, string>>

export function to_project_form_data(project: AdminProject | null): ProjectFormData {
  return {
    title: project?.title ?? '',
    perex: project?.perex ?? '',
    starts_on: project?.starts_on ?? '',
    ends_on: project?.ends_on ?? '',
    funder_id: project?.funder_id ?? '',
  }
}

const length = (value: string) => [...value].length
const DATE = /^\d{4}-\d{2}-\d{2}$/

function check_date(value: string) {
  if (!DATE.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    return 'Zadejte platné datum.'
  }
  if (value < MIN_PROJECT_DATE || value > MAX_PROJECT_DATE) {
    return 'Datum musí být mezi lety 1990 a 2100.'
  }
  return ''
}

export function validate_project_form(form: ProjectFormData): ProjectFormErrors {
  const errors: ProjectFormErrors = {}
  const title = form.title.trim()
  const perex = form.perex.trim()

  if (title === '') {
    errors.title = 'Vyplňte název projektu.'
  } else if (length(title) > PROJECT_LIMITS.title) {
    errors.title = `Název může mít nejvýše ${PROJECT_LIMITS.title} znaků.`
  }
  if (perex === '') {
    errors.perex = 'Vyplňte popis projektu. Bez něj by karta na webu byla prázdná.'
  } else if (length(perex) > PROJECT_LIMITS.perex) {
    errors.perex = `Popis může mít nejvýše ${PROJECT_LIMITS.perex} znaků.`
  }
  if (form.starts_on === '') {
    errors.starts_on = 'Vyplňte začátek projektu.'
  } else if (check_date(form.starts_on)) {
    errors.starts_on = check_date(form.starts_on)
  }
  if (form.ends_on !== '') {
    if (check_date(form.ends_on)) {
      errors.ends_on = check_date(form.ends_on)
    } else if (!errors.starts_on && form.ends_on < form.starts_on) {
      errors.ends_on = 'Konec nesmí být před začátkem projektu.'
    }
  }
  return errors
}

export function to_project_request(form: ProjectFormData): ProjectRequest {
  return {
    title: form.title.trim(),
    perex: form.perex.trim(),
    starts_on: form.starts_on,
    ends_on: form.ends_on === '' ? null : form.ends_on,
    funder_id: form.funder_id === '' ? null : form.funder_id,
  }
}

export function is_project_form_dirty(form: ProjectFormData, project: AdminProject | null) {
  const saved = to_project_form_data(project)
  return (
    form.title.trim() !== saved.title ||
    form.perex.trim() !== saved.perex ||
    form.starts_on !== saved.starts_on ||
    form.ends_on !== saved.ends_on ||
    form.funder_id !== saved.funder_id
  )
}

const GENERAL_FIELD_ERRORS: Record<string, string> = {
  title: 'Název se nepodařilo uložit. Zkontrolujte ho a zkuste to znovu.',
  perex: 'Popis se nepodařilo uložit. Zkontrolujte ho a zkuste to znovu.',
  starts_on: 'Začátek se nepodařilo uložit. Zkontrolujte datum a zkuste to znovu.',
  ends_on: 'Konec se nepodařilo uložit. Zkontrolujte datum a zkuste to znovu.',
  funder_id: 'Poskytovatele se nepodařilo uložit. Vyberte ho znovu.',
}

export function get_project_field_errors(error: ApiValidationError): ProjectFormErrors {
  const errors: ProjectFormErrors = get_support_field_errors(error, GENERAL_FIELD_ERRORS)
  // The marker is in the record of the funder, not in a text of this form.
  if (
    error.errors.some(
      ({ field, message }) => field === 'funder_id' && message === API_MARKER_MESSAGE
    )
  ) {
    errors.funder_id =
      'Projekt je na webu, ale jméno nebo text loga poskytovatele je pracovní. Nejdřív ho upravte v seznamu poskytovatelů.'
  }
  return errors
}

export const PROJECT_NOT_FOUND = 'Projekt už neexistuje. Mohl ho mezitím smazat někdo jiný.'

export function get_project_error_message(error: unknown) {
  return get_support_common_error(error, PROJECT_NOT_FOUND)
}

// „2025 a 2026“, „2024, 2025 a 2026“.
export function format_years(years: number[]) {
  if (years.length <= 1) {
    return years.join('')
  }
  return `${years.slice(0, -1).join(', ')} a ${years[years.length - 1]}`
}

// Deleting a project also takes it out of every year, so the question names them.
export function get_project_delete_confirmation(project: AdminProject): ConfirmationRequest {
  const years =
    project.years.length === 0
      ? 'Projekt není zařazený v žádném roce.'
      : project.years.length === 1
        ? `Zmizí z roku ${project.years[0]}, a pokud je rok zveřejněný, i z webu.`
        : `Zmizí z let ${format_years(project.years)}, a pokud jsou zveřejněné, i z webu.`
  return {
    title: 'Smazat projekt',
    text: `Smazat projekt ${project.title}? ${years} Smazaný projekt nepůjde obnovit.`,
    confirm_label: 'Smazat projekt',
  }
}
